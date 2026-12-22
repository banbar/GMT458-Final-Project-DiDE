'use strict';
/* Starts the real application on a temporary database. Runs only when TEST_DATABASE_URL points
 * to a PostgreSQL server with PostGIS, for example postgres://postgres:pw@127.0.0.1:5432/postgres */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { Client } = require('pg');

const ADMIN_URL = process.env.TEST_DATABASE_URL;
const PORT = 3999;
const BASE = `http://127.0.0.1:${PORT}`;
const PASSWORD = 'Test2026!.';

test('hotspot API', { skip: ADMIN_URL ? false : 'TEST_DATABASE_URL is not set', timeout: 120000 }, async t => {
  const name = `dide_test_${process.pid}_${Date.now()}`;
  const url = new URL(ADMIN_URL);
  url.pathname = `/${name}`;
  const admin = new Client({ connectionString: ADMIN_URL });
  await admin.connect();
  await admin.query(`CREATE DATABASE ${name}`);
  let log = '', db;
  const app = spawn(process.execPath, ['docker/start.js'], {
    cwd: path.join(__dirname, '..'),
    env: { ...process.env, DATABASE_URL: url.href, PORT: String(PORT), JWT_SECRET: 'test-secret', EMAIL_KEY_SEED: 'test',
           SEED_DEMO: 'true', DEMO_PASSWORD: PASSWORD, HOTSPOT_CACHE_MS: '0' }
  });
  app.stdout.on('data', d => { log += d; });
  app.stderr.on('data', d => { log += d; });
  t.after(async () => {
    app.kill('SIGKILL');
    if (db) await db.end();
    await admin.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
    await admin.end();
  });

  let up = false;
  for (let i = 0; i < 60 && !up; i++) {
    up = await fetch(`${BASE}/health`).then(r => r.ok, () => false);
    if (!up) await new Promise(r => setTimeout(r, 500));
  }
  assert.ok(up, `application did not start:\n${log}`);
  db = new Client({ connectionString: url.href });
  await db.connect();

  const login = async user => {
    const r = await fetch(`${BASE}/api/auth/login`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ usernameOrEmail: user, password: PASSWORD })
    });
    assert.equal(r.status, 200);
    return (await r.json()).token;
  };
  const token = await login('demo_supervisor');
  const get = (query = '', tok = token) =>
    fetch(`${BASE}/api/admin/hotspots${query}`, { headers: tok ? { authorization: `Bearer ${tok}` } : {} });
  const json = async query => { const r = await get(query); assert.equal(r.status, 200); return r.json(); };

  await t.test('only supervisors may use it', async () => {
    assert.equal((await get('', null)).status, 401);
    assert.equal((await get('', await login('demo_expert'))).status, 403);
  });

  await t.test('the four places planted in the demo data are found', async () => {
    const d = await json('');
    assert.equal(d.summary.total, 600);
    assert.equal(d.summary.clustered + d.summary.noise, 600);
    assert.equal(d.features.length, 4);
    const planted = [[32.7349, 39.8686], [32.7480, 39.8765], [32.7215, 39.8605], [32.7600, 39.8600]];
    for (const [lon, lat] of planted) {
      assert.ok(d.features.some(f => Math.hypot(f.properties.centre[0] - lon, f.properties.centre[1] - lat) < 0.001));
    }
    const counts = d.features.map(f => f.properties.count);
    assert.deepEqual(counts, [...counts].sort((a, b) => b - a));
    for (const f of d.features) assert.equal(f.properties.types.reduce((s, x) => s + x.count, 0), f.properties.count);
  });

  await t.test('invalid input is answered with 400 and a readable message', async () => {
    const r = await get('?eps=-1');
    assert.equal(r.status, 400);
    const d = await r.json();
    assert.equal(d.parameter, 'eps');
    assert.notEqual(d.message, 'hotspotInvalid');
  });

  await t.test('eps boundary values 10 and 5000 work in the database', async () => {
    const smallest = await json('?eps=10'), largest = await json('?eps=5000');
    assert.equal(smallest.params.eps, 10);
    assert.equal(largest.params.eps, 5000);
    assert.equal(largest.features.length, 1);                   // everything merges into one hotspot
    assert.ok(smallest.summary.clustered < largest.summary.clustered);
    assert.equal((await get('?eps=9.99')).status, 400);
    assert.equal((await get('?eps=5000.01')).status, 400);
  });

  await t.test('SQL injection attempts are refused and leave the table intact', async () => {
    const attack = encodeURIComponent("1); DROP TABLE public.event; --");
    for (const name of ['eps', 'minpts', 'event_type', 'from', 'to']) {
      const r = await get(`?${name}=${attack}`);
      assert.equal(r.status, 400);
      assert.equal((await r.json()).parameter, name);
    }
    assert.equal((await db.query('SELECT count(*)::int AS n FROM public.event')).rows[0].n, 600);
  });

  await t.test('distance is in metres, and dates and inactive events are respected', async () => {
    await db.query('DELETE FROM public.event');
    // three events at one longitude, 100 m apart (1 degree of latitude is about 111 km)
    await db.query(`INSERT INTO public.event (geom, event_type, active, created_at)
      SELECT ST_SetSRID(ST_MakePoint(32.73, 39.86 + i * 100 / 111035.0), 4326),
             (SELECT min(event_type_id) FROM public.event_type), true, '2026-05-10 12:00'
        FROM generate_series(0, 2) i`);
    assert.equal((await json('?eps=95&minpts=2')).features.length, 0);
    const d = await json('?eps=105&minpts=2');
    assert.equal(d.features.length, 1);
    // 200 m line buffered by 52.5 m: 200 * 105 + about pi * 52.5^2 = 2.97 ha at most
    const { area_ha, density_ha } = d.features[0].properties;
    assert.ok(area_ha > 2.9 && area_ha < 2.98, `area ${area_ha}`);
    assert.ok(Math.abs(density_ha - 3 / area_ha) < 0.01, `density ${density_ha}`);
    assert.equal(d.features[0].geometry.type, 'Polygon');       // collinear points still give an area
    assert.equal((await json('?eps=105&minpts=2&from=2026-05-10&to=2026-05-10')).summary.total, 3);
    assert.equal((await json('?eps=105&minpts=2&from=2026-05-11')).summary.total, 0);
    await db.query('UPDATE public.event SET active = false');
    assert.deepEqual((await json('')).summary, { total: 0, clustered: 0, noise: 0, hotspots: 0 });
  });
});
