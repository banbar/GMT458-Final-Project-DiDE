'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');

// Only the hosted classroom instance needs these defaults. Keep existing installs configurable.
function configureRender(env) {
  if (env.RENDER !== 'true') return;
  for (const key of ['DATABASE_URL', 'JWT_SECRET', 'EMAIL_ENCRYPTION_KEY', 'RENDER_EXTERNAL_URL']) {
    if (!env[key]) throw new Error('Missing Render setting ' + key);
  }
  const defaults = {
    CORS_ORIGIN: new URL(env.RENDER_EXTERNAL_URL).origin, NODE_ENV: 'production',
    RESTRICT_GNSS: 'false', CASE_STUDY: 'Hacettepe', OSRM_AUTOSTART: 'false',
    EVENT_TYPE_VALIDITY_UNITS: 'days;months;seconds', OPEN_DATA: 'false',
    SITE_TITLE: 'DiDe', SITE_LOGO_URL: '/DiDe-Logo.png', DEFAULT_LANG: 'TR',
    MAP_INITIAL_LAT: '39.869', MAP_INITIAL_LNG: '32.734', MAP_INITIAL_ZOOM: '15',
    PGPOOL_MAX: '5'
  };
  for (const [name, value] of Object.entries(defaults)) env[name] ??= value;
}

async function transaction(pool, fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(4582027)');
    await fn(client);
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

// The upstream install script contains legacy cleanup. Never replay it over an existing schema.
async function installEmptyDatabase(pool) {
  await transaction(pool, async client => {
    const { rows } = await client.query(`SELECT count(*)::int AS n FROM pg_tables
      WHERE schemaname='public' AND tablename IN ('users','event_type','event','agrees','newsletter')`);
    if (rows[0].n) return;
    const file = path.join(__dirname, 'docs', 'initial_setup', '1_database_tables.sql');
    await client.query(await fs.readFile(file, 'utf8'));
  });
}

// Explicit opt-in. Only the reserved, verified example.invalid demo identity follows
// the operator's test password. Never change roles, verification flags or locked accounts.
async function provisionDemo(pool, password, encryptEmail) {
  if (!password) return;
  if (password.length < 16 || Buffer.byteLength(password) > 72) throw new Error('Invalid DIDE_DEMO_PASSWORD length');
  await transaction(pool, async client => {
    const email = encryptEmail('dide_demo@example.invalid');
    const existing = await client.query(
      "SELECT 1 FROM public.users WHERE lower(btrim(username))='dide_demo' OR email=$1", [email]);
    await client.query("SELECT set_config('app.password_plain', $1, true)", [password]);
    if (existing.rowCount) {
      await client.query(`UPDATE public.users SET password_hash = crypt($1, gen_salt('bf', 10))
        WHERE username='dide_demo' AND email=$2 AND role='user'
          AND is_active AND email_verified AND is_verified AND NOT two_factor_enabled
          AND password_hash <> crypt($1, password_hash)`, [password, email]);
      return;
    }
    await client.query(`INSERT INTO public.users
      (username, password_hash, role, email, email_verified, is_verified, is_active, registration_date)
      VALUES ('dide_demo', crypt($1, gen_salt('bf', 10)), 'user', $2, true, true, true, now())`, [password, email]);
    await client.query(`INSERT INTO public.event_type
      (event_type_name, event_type_name_translations, active, public_, is_point)
      SELECT 'Çevre gözlemi', 'Environmental observation', true, true, true
      WHERE NOT EXISTS (SELECT 1 FROM public.event_type
        WHERE event_type_name='Çevre gözlemi' OR event_type_name_translations='Environmental observation')`);
  });
}
module.exports = { configureRender, installEmptyDatabase, provisionDemo };
