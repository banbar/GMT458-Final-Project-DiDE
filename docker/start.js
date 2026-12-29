// Container entry point: prepares an empty database, then starts DiDE (index.js).
// Needed on hosts such as Render, where the setup SQL cannot be run by hand on the free plan.
const fs = require('fs');
const path = require('path');
const { Client } = require('pg');

const ROOT = path.join(__dirname, '..');

function dbConfig() {
  if (process.env.DATABASE_URL) return { connectionString: process.env.DATABASE_URL };
  return {
    host: process.env.PGHOST || '127.0.0.1',
    port: Number(process.env.PGPORT) || 5432,
    user: process.env.PGUSER,
    password: process.env.PGPASSWORD,
    database: process.env.PGDATABASE,
  };
}

// 1) Tables: only when they do not exist yet, so existing data is never touched.
async function createTables(db) {
  const { rows } = await db.query(`SELECT to_regclass('public.event') IS NOT NULL AS ready`);
  if (rows[0].ready) return;
  await db.query(fs.readFileSync(path.join(ROOT, 'docs/initial_setup/1_database_tables.sql'), 'utf8'));
  console.log('[SETUP] Database tables created.');
  if (process.env.LOAD_DEMO_DATA === 'true') {
    await db.query(fs.readFileSync(path.join(__dirname, 'demo_data.sql'), 'utf8'));
    console.log('[SETUP] Synthetic demo events added.');
  }
}

// 2) Optional expert account, so that reviewers can add events without an e-mail server.
async function createExpert(db) {
  const username = (process.env.DEMO_EXPERT_USERNAME || '').trim();
  const password = process.env.DEMO_EXPERT_PASSWORD || '';
  if (!username || !password) return;
  const found = await db.query('SELECT 1 FROM users WHERE lower(btrim(username)) = lower($1)', [username]);
  if (found.rowCount) return;
  await db.query('BEGIN');
  try {
    await db.query(`SELECT set_config('app.password_plain', $1, true)`, [password]);
    await db.query(
      `INSERT INTO users (username, password_hash, role, email, email_verified, is_verified, is_active)
       VALUES ($1, crypt($2, gen_salt('bf', 10)), 'user', $3, true, true, true)`,
      [username, password, `${username}@example.com`]
    );
    await db.query('COMMIT');
    console.log('[SETUP] Demo expert account created.');
  } catch (e) {
    await db.query('ROLLBACK');
    console.error('[SETUP] Demo expert account was not created:', e.message);
  }
}

async function main() {
  // Render tells the service its public https address; the CORS check needs it.
  if (!process.env.CORS_ORIGIN && process.env.RENDER_EXTERNAL_URL) {
    process.env.CORS_ORIGIN = process.env.RENDER_EXTERNAL_URL;
  }
  const db = new Client(dbConfig());
  await db.connect();
  try {
    await createTables(db);
    await createExpert(db);
  } finally {
    await db.end();
  }
  require('../index.js');
}

main().catch((e) => {
  console.error('[SETUP] Database setup failed:', e.message);
  process.exit(1);
});
