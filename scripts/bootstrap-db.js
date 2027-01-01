// scripts/bootstrap-db.js
// Automatically initializes PostGIS, core DiDE tables (1_database_tables.sql),
// and optional Beytepe Campus demo data (5_demo_seed.sql) on first boot.
// Safe and idempotent — skips cleanly if tables/data already exist.

require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');

const ENABLED = String(process.env.AUTO_BOOTSTRAP_DB || 'false').toLowerCase() === 'true';
const SEED_DEMO = String(process.env.AUTO_SEED_DEMO || 'false').toLowerCase() === 'true';

if (!ENABLED) {
  console.log('[BOOTSTRAP] AUTO_BOOTSTRAP_DB is disabled; skipping.');
  process.exit(0);
}

const DATABASE_URL = process.env.DATABASE_URL || '';
const sslEnv = String(process.env.PGSSL || process.env.PGSSLMODE || process.env.DATABASE_SSL || '').toLowerCase();
const sslFromUrl = /sslmode=require|ssl=true/i.test(DATABASE_URL);
const needSSL = sslEnv === '1' || sslEnv === 'true' || sslEnv === 'require' || sslFromUrl;

const pool = new Pool(
  DATABASE_URL
    ? { connectionString: DATABASE_URL, ssl: needSSL ? { rejectUnauthorized: false } : undefined }
    : {
        host: process.env.PGHOST || '127.0.0.1',
        port: parseInt(process.env.PGPORT, 10) || 5432,
        user: process.env.PGUSER || 'postgres',
        password: process.env.PGPASSWORD,
        database: process.env.PGDATABASE || 'dide_db',
        ssl: needSSL ? { rejectUnauthorized: false } : undefined,
      }
);

async function waitForDb(retries = 20, delayMs = 2000) {
  for (let i = 1; i <= retries; i++) {
    try {
      await pool.query('SELECT 1');
      return true;
    } catch (e) {
      console.log(`[BOOTSTRAP] Waiting for PostgreSQL (${i}/${retries}): ${e.message}`);
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
  return false;
}

async function runSqlFile(relPath) {
  const full = path.join(__dirname, '..', relPath);
  if (!fs.existsSync(full)) {
    console.warn(`[BOOTSTRAP] SQL file not found: ${relPath}`);
    return;
  }
  const sql = fs.readFileSync(full, 'utf8');
  await pool.query(sql);
  console.log(`[BOOTSTRAP] Applied ${relPath}`);
}

(async () => {
  try {
    const ok = await waitForDb();
    if (!ok) {
      console.error('[BOOTSTRAP] PostgreSQL not reachable; proceeding to server startup.');
      process.exit(0);
    }
    await runSqlFile('docs/initial_setup/1_database_tables.sql');
    if (SEED_DEMO) {
      await runSqlFile('docs/initial_setup/5_demo_seed.sql');
    }
    console.log('[BOOTSTRAP] Database ready.');
  } catch (e) {
    console.error('[BOOTSTRAP] Warning during DB init:', e.message);
  } finally {
    await pool.end().catch(() => {});
  }
})();
