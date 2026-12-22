'use strict';
/* Demo data for testing: node scripts/seed-demo.js [number of events, default 600]
 * Synthetic events around Beytepe, Ankara: four dense places plus scattered background.
 * Accounts: demo_supervisor and demo_expert, password = DEMO_PASSWORD (required).
 * demo_supervisor has no 2FA so that reviewers can sign in; never seed a real installation. */
const { Client } = require('pg');

const TYPES = [
  ['Çöp Birikintisi', 'Litter'], ['Su Kirliliği', 'Water pollution'],
  ['Kaldırım Hasarı', 'Damaged pavement'], ['Gürültü', 'Noise']
];
// lon, lat, spread in degrees, share of all events
const PLACES = [
  [32.7349, 39.8686, 0.0012, 0.25], [32.7480, 39.8765, 0.0010, 0.18],
  [32.7215, 39.8605, 0.0014, 0.15], [32.7600, 39.8600, 0.0009, 0.10]
];

// Small deterministic generator (mulberry32): the same data on every run.
function random(seed) {
  return () => {
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeEvents(n, seed = 458) {
  const rnd = random(seed);
  const gauss = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());
  const out = [];
  for (let i = 0; i < n; i++) {
    let r = rnd(), place = null, idx = -1;
    for (let k = 0; k < PLACES.length; k++) { if (r < PLACES[k][3]) { place = PLACES[k]; idx = k; break; } r -= PLACES[k][3]; }
    const lon = place ? place[0] + gauss() * place[2] : 32.68 + rnd() * 0.13;
    const lat = place ? place[1] + gauss() * place[2] : 39.83 + rnd() * 0.08;
    // each dense place has a dominant type
    const type = place && rnd() < 0.7 ? idx : Math.floor(rnd() * TYPES.length);
    out.push({ lon, lat, type, daysAgo: rnd() * 180 });
  }
  return out;
}

async function seed(client, n, password) {
  await client.query('BEGIN');
  try {
    await client.query(`SELECT set_config('app.password_plain', $1, true)`, [password]);
    for (const [name, role] of [['demo_supervisor', 'supervisor'], ['demo_expert', 'user']]) {
      await client.query(
        `INSERT INTO public.users (username, password_hash, role, email, email_verified, is_verified, is_active, two_factor_enabled)
         SELECT $1::text, crypt($2::text, gen_salt('bf', 10)), $3::text, $1::text || '@example.com', true, true, true, false
          WHERE NOT EXISTS (SELECT 1 FROM public.users WHERE username = $1::text)`, [name, password, role]);
    }
    const ids = [];
    for (const [tr, en] of TYPES) {
      const found = await client.query('SELECT event_type_id AS id FROM public.event_type WHERE event_type_name = $1', [tr]);
      ids.push(found.rowCount ? found.rows[0].id : (await client.query(
        `INSERT INTO public.event_type (event_type_name, event_type_name_translations, active, "public_", created_by_name, created_by_role_name)
         VALUES ($1, $2, true, true, 'demo_supervisor', 'supervisor') RETURNING event_type_id AS id`, [tr, en])).rows[0].id);
    }
    await client.query(`DELETE FROM public.event WHERE description = 'Demo event'`);
    const ev = makeEvents(n);
    await client.query(
      `INSERT INTO public.event (latitude, longitude, geom, event_type, description, created_by_name, created_by_role_name, created_by_id, active, created_at, last_agreed_date)
       SELECT d.lat, d.lon, ST_SetSRID(ST_MakePoint(d.lon, d.lat), 4326), d.type, 'Demo event', u.username, u.role, u.id, true,
              now() - d.days * interval '1 day', now() - d.days * interval '1 day'
         FROM unnest($1::float8[], $2::float8[], $3::int[], $4::float8[]) AS d(lat, lon, type, days)
        CROSS JOIN (SELECT id, username, role FROM public.users WHERE username = 'demo_expert') u`,
      [ev.map(e => e.lat), ev.map(e => e.lon), ev.map(e => ids[e.type]), ev.map(e => e.daysAgo)]);
    await client.query('COMMIT');
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  }
  await client.query('ANALYZE public.event');
}

async function main() {
  const n = Number(process.argv[2] || 600);
  if (!Number.isInteger(n) || n < 1 || n > 500000) throw new Error('number of events must be 1-500000');
  if (!process.env.DEMO_PASSWORD) throw new Error('set DEMO_PASSWORD first');
  const client = new Client(process.env.DATABASE_URL ? { connectionString: process.env.DATABASE_URL } : {});
  await client.connect();
  try { await seed(client, n, process.env.DEMO_PASSWORD); } finally { await client.end(); }
  console.log(`Seeded ${n} demo events, users demo_supervisor and demo_expert.`);
}

if (require.main === module) {
  require('dotenv').config();
  main().catch(e => { console.error('[seed]', e.message); process.exit(1); });
}
module.exports = { makeEvents, seed };
