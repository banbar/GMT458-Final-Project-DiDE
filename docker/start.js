'use strict';
/* Container entry point: fills in defaults, creates the tables on an empty database,
 * optionally adds demo data, then starts DiDe. */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { Client } = require('pg');

const root = path.join(__dirname, '..');
const env = process.env;
const DEFAULTS = {
  PORT: '3000', CASE_STUDY: 'Hacettepe', restrictGNSS: 'false', OPEN_DATA: 'false',
  EVENT_TYPE_VALIDITY_UNITS: 'days;months;seconds', OSRM_AUTOSTART: 'false', DEFAULT_LANG: 'TR',
  MAP_INITIAL_LAT: '39.8686', MAP_INITIAL_LNG: '32.7349', MAP_INITIAL_ZOOM: '13',
  SITE_TITLE: 'DiDe', PGPOOL_MAX: '20',
  LICENSE_CITIZEN: 'citizen_license.txt', LICENSE_EXPERT: 'expert_license.txt', LICENSE_SUPERVISOR: 'supervisor_license.txt'
};
for (const [k, v] of Object.entries(DEFAULTS)) if (!env[k]) env[k] = v;
// Render publishes the site's own https address in this variable
if (!env.CORS_ORIGIN) env.CORS_ORIGIN = env.RENDER_EXTERNAL_URL || `http://localhost:${env.PORT}`;
// Generated secrets may contain characters that EMAIL_ENCRYPTION_KEY refuses, so hash them
if (!env.EMAIL_ENCRYPTION_KEY && env.EMAIL_KEY_SEED) {
  env.EMAIL_ENCRYPTION_KEY = crypto.createHash('sha256').update(env.EMAIL_KEY_SEED).digest('hex');
}

async function connect() {
  for (let attempt = 1; ; attempt++) {
    const client = new Client(env.DATABASE_URL ? { connectionString: env.DATABASE_URL } : {});
    try { await client.connect(); return client; } catch (e) {
      await client.end().catch(() => {});
      if (attempt === 15) throw e;
      console.log(`[start] database not ready (${e.code || e.message}), retrying...`);
      await new Promise(r => setTimeout(r, 2000));
    }
  }
}

async function main() {
  if (!env.JWT_SECRET) throw new Error('JWT_SECRET is not set');
  const client = await connect();
  try {
    const { rows } = await client.query(`SELECT to_regclass('public.event') IS NULL AS empty`);
    if (rows[0].empty) {
      console.log('[start] empty database: creating tables');
      await client.query(fs.readFileSync(path.join(root, 'docs/initial_setup/1_database_tables.sql'), 'utf8'));
    }
    if (env.SEED_DEMO === 'true') {
      if (!env.DEMO_PASSWORD) throw new Error('SEED_DEMO=true needs DEMO_PASSWORD');
      const seeded = await client.query(`SELECT 1 FROM public.users WHERE username = 'demo_supervisor'`);
      if (!seeded.rowCount) {
        await require('../scripts/seed-demo').seed(client, 600, env.DEMO_PASSWORD);
        console.log('[start] demo data added');
      }
    }
  } finally { await client.end(); }
  require('../index.js');
}

main().catch(e => { console.error('[start]', e.message); process.exit(1); });
