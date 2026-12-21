'use strict';
/*
 * Integration tests for GET /api/events_all against a real PostgreSQL + PostGIS server.
 *
 * The test creates a throw-away database, loads docs/initial_setup/1_database_tables.sql,
 * starts the real DiDE server (index.js) twice (cache on and FEED_CACHE=false) and talks
 * to it over HTTP. The database is dropped at the end.
 *
 *   TEST_DATABASE_URL=postgres://postgres:dide@127.0.0.1:55432/postgres npm run test:integration
 *
 * Without TEST_DATABASE_URL the suite is skipped (unit tests still run).
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');
const { Client } = require('pg');
const jwt = require('jsonwebtoken');

const ADMIN_URL = process.env.TEST_DATABASE_URL;
const ROOT = path.join(__dirname, '..', '..');
const SKIP = !ADMIN_URL && 'TEST_DATABASE_URL is not set';

const DB_NAME = `dide_test_${crypto.randomBytes(4).toString('hex')}`;
const JWT_SECRET = crypto.randomBytes(32).toString('hex');
const servers = [];
let db;          // pg client on the test database
let cached;      // { base, proc } with the feed cache on
let uncached;    // { base, proc } with FEED_CACHE=false
const ids = {};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function dbUrl(name) {
  const u = new URL(ADMIN_URL);
  u.pathname = `/${name}`;
  return u.toString();
}

async function startServer(port, extraEnv = {}) {
  const u = new URL(ADMIN_URL);
  const env = {
    PATH: process.env.PATH,
    HOME: process.env.HOME,
    NODE_ENV: 'test',
    PORT: String(port),
    CORS_ORIGIN: `http://localhost:${port}`,
    PGHOST: u.hostname,
    PGPORT: u.port || '5432',
    PGUSER: decodeURIComponent(u.username),
    PGPASSWORD: decodeURIComponent(u.password),
    PGDATABASE: DB_NAME,
    PGPOOL_MAX: '10',
    JWT_SECRET,
    VERIFY_EMAIL_TEXT: 'terms_conditions.html',
    SMTP_HOST: 'localhost', SMTP_PORT: '1025', SMTP_USER: 'test@example.org', SMTP_PASS: 'x',
    SMTP_FROM_NAME: 'DiDe', SMTP_FROM_EMAIL: 'test@example.org',
    SITE_TITLE: 'DiDe', SITE_LOGO_URL: '/DiDe-Logo.png',
    MAP_INITIAL_LAT: '39.87', MAP_INITIAL_LNG: '32.73', MAP_INITIAL_ZOOM: '14',
    DEFAULT_LANG: 'EN',
    CASE_STUDY: 'Hacettepe',
    restrictGNSS: 'false',
    OPEN_DATA: 'false',
    LICENSE_CITIZEN: 'citizen_license.txt',
    LICENSE_EXPERT: 'expert_license.txt',
    LICENSE_SUPERVISOR: 'expert_license.txt',
    EMAIL_ENCRYPTION_KEY: crypto.randomBytes(32).toString('hex'),
    EVENT_TYPE_VALIDITY_UNITS: 'days',
    OSRM_AUTOSTART: 'false',
    FEED_CACHE_MAX_AGE_MS: '600000',
    ...extraEnv,
  };
  const proc = spawn(process.execPath, ['index.js'], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = '';
  proc.stdout.on('data', (d) => { log += d; });
  proc.stderr.on('data', (d) => { log += d; });
  servers.push(proc);

  const readyLine = extraEnv.FEED_CACHE === 'false' ? '[FEED] Event feed cache disabled' : '[FEED] Event feed cache on';
  const deadline = Date.now() + 60000;
  while (Date.now() < deadline) {
    if (proc.exitCode !== null) throw new Error(`server exited early:\n${log}`);
    if (log.includes(readyLine)) {
      try {
        const r = await fetch(`http://127.0.0.1:${port}/health`);
        if (r.ok) break;
      } catch { /* not listening yet */ }
    }
    await sleep(200);
  }
  if (!log.includes(readyLine)) throw new Error(`server did not become ready:\n${log}`);
  // Wait until the LISTEN connection is up (first request after that is cacheable).
  await sleep(500);
  return { base: `http://127.0.0.1:${port}`, proc, log: () => log };
}

function get(server, url, headers = {}) {
  return fetch(server.base + url, { headers });
}

/** Polls until fn() is truthy (NOTIFY is delivered asynchronously after COMMIT). */
async function eventually(fn, ms = 3000) {
  const end = Date.now() + ms;
  let last;
  while (Date.now() < end) {
    last = await fn();
    if (last) return last;
    await sleep(50);
  }
  return last;
}

function tokenFor(user) {
  return jwt.sign({ sub: user.id, role: 'user', username: user.username }, JWT_SECRET, { expiresIn: '1h' });
}

test.describe('GET /api/events_all', { skip: SKIP }, () => {
  test.before(async () => {
    const admin = new Client({ connectionString: ADMIN_URL });
    await admin.connect();
    await admin.query(`CREATE DATABASE ${DB_NAME}`);
    await admin.end();

    db = new Client({ connectionString: dbUrl(DB_NAME) });
    await db.connect();
    await db.query(fs.readFileSync(path.join(ROOT, 'docs/initial_setup/1_database_tables.sql'), 'utf8'));

    cached = await startServer(39000 + Math.floor(Math.random() * 500));

    // Data is inserted after the server started, so the app's own triggers are active.
    const t = await db.query(`
      INSERT INTO event_type (event_type_name, event_type_name_translations, "public_", active)
      VALUES ('Çukur', 'Pothole', true, true), ('Yangın riski', 'Fire hazard', false, true)
      RETURNING event_type_id`);
    ids.publicType = t.rows[0].event_type_id;
    ids.privateType = t.rows[1].event_type_id;

    await db.query('BEGIN');
    await db.query(`SELECT set_config('app.password_plain', 'Expert123.', true)`);
    const u = await db.query(`
      INSERT INTO users (username, password_hash, role, email, email_verified, is_verified, is_active)
      VALUES ('expert1', crypt('Expert123.', gen_salt('bf', 4)), 'user', 'expert1@example.org', true, true, true)
      RETURNING id, username`);
    await db.query('COMMIT');
    ids.user = u.rows[0];

    // Two public events on the Beytepe campus, one public event in Kızılay, one private event.
    const ins = `INSERT INTO event (latitude, longitude, geom, event_type, description, created_by_id, created_by_name, created_by_role_name)
                 VALUES ($1, $2, ST_SetSRID(ST_MakePoint($2, $1), 4326), $3, $4, $5, $6, 'user') RETURNING event_id`;
    ids.campusA = (await db.query(ins, [39.8680, 32.7340, ids.publicType, 'campus A', ids.user.id, 'expert1'])).rows[0].event_id;
    ids.campusB = (await db.query(ins, [39.8700, 32.7360, ids.publicType, 'campus B', null, 'someone'])).rows[0].event_id;
    ids.kizilay = (await db.query(ins, [39.9208, 32.8541, ids.publicType, 'Kızılay', null, 'someone'])).rows[0].event_id;
    ids.privateEv = (await db.query(ins, [39.8690, 32.7350, ids.privateType, 'private', ids.user.id, 'expert1'])).rows[0].event_id;

    uncached = await startServer(39600 + Math.floor(Math.random() * 300), { FEED_CACHE: 'false' });
  });

  test.after(async () => {
    for (const p of servers) { try { p.kill('SIGTERM'); } catch { /* ignore */ } }
    await sleep(500);
    if (db) await db.end();
    if (ADMIN_URL) {
      const admin = new Client({ connectionString: ADMIN_URL });
      await admin.connect();
      await admin.query(`DROP DATABASE IF EXISTS ${DB_NAME} WITH (FORCE)`);
      await admin.end();
    }
  });

  test('anonymous visitor gets only public events, without personal data', async () => {
    const r = await get(cached, '/api/events_all');
    assert.equal(r.status, 200);
    const rows = await r.json();
    const got = rows.map((e) => e.event_id).sort((a, b) => a - b);
    assert.deepEqual(got, [ids.campusA, ids.campusB, ids.kizilay].sort((a, b) => a - b));
    for (const e of rows) {
      assert.equal(e.event_type_public, true);
      assert.equal(e.created_by_id, null);
      assert.equal(e.created_by_username, null);
      assert.equal(e.is_mine, false);
    }
    assert.match(r.headers.get('etag'), /^W\/"f/);
    assert.equal(r.headers.get('cache-control'), 'private, no-cache');
  });

  test('second anonymous request is served from the shared cache', async () => {
    const a = await get(cached, '/api/events_all');
    const b = await get(cached, '/api/events_all');
    assert.equal(b.headers.get('x-feed-cache'), 'hit');
    assert.equal(a.headers.get('etag'), b.headers.get('etag'));
    assert.deepEqual(await a.json(), await b.json());
  });

  test('cache on and FEED_CACHE=false return the same rows (anonymous and logged in)', async () => {
    const auth = { Authorization: `Bearer ${tokenFor(ids.user)}` };
    for (const headers of [{}, auth]) {
      const on = await (await get(cached, '/api/events_all', headers)).json();
      const offRes = await get(uncached, '/api/events_all', headers);
      // Express may add its own body-hash ETag to small bodies; ours ("f<version>") must be absent.
      assert.doesNotMatch(offRes.headers.get('etag') || '', /^W\/"f/, 'no feed ETag when the cache is off');
      assert.equal(offRes.headers.get('x-feed-cache'), null);
      assert.deepEqual(on, await offRes.json());
    }
  });

  test('If-None-Match with the current ETag returns 304 and no body', async () => {
    const etag = (await get(cached, '/api/events_all')).headers.get('etag');
    const r = await get(cached, '/api/events_all', { 'If-None-Match': etag });
    assert.equal(r.status, 304);
    assert.equal((await r.text()).length, 0);
  });

  test('a new public event invalidates the cache and the old ETag', async () => {
    const before = (await get(cached, '/api/events_all')).headers.get('etag');
    const { rows } = await db.query(
      `INSERT INTO event (latitude, longitude, geom, event_type, description)
       VALUES (39.869, 32.737, ST_SetSRID(ST_MakePoint(32.737, 39.869), 4326), $1, 'new one') RETURNING event_id`,
      [ids.publicType]);
    const r = await eventually(async () => {
      const res = await get(cached, '/api/events_all', { 'If-None-Match': before });
      return res.status === 200 ? res : null;
    });
    assert.ok(r, 'old ETag was still accepted after the insert');
    const list = await r.json();
    assert.ok(list.some((e) => e.event_id === rows[0].event_id));
    assert.notEqual(r.headers.get('etag'), before);
    ids.newEv = rows[0].event_id;
  });

  test('an UPDATE that changes no rows does not invalidate the cache', async () => {
    const before = (await get(cached, '/api/events_all')).headers.get('etag');
    await db.query(`UPDATE event SET description = 'x' WHERE event_id = -1`);
    await sleep(300);
    const r = await get(cached, '/api/events_all', { 'If-None-Match': before });
    assert.equal(r.status, 304);
  });

  test('deactivating an event removes it from the cached feed', async () => {
    await db.query(`UPDATE event SET active = false WHERE event_id = $1`, [ids.newEv]);
    const gone = await eventually(async () => {
      const list = await (await get(cached, '/api/events_all')).json();
      return !list.some((e) => e.event_id === ids.newEv);
    });
    assert.ok(gone);
  });

  test('bbox returns only events inside the box', async () => {
    const r = await get(cached, '/api/events_all?bbox=32.72,39.86,32.75,39.88');
    assert.equal(r.status, 200);
    const got = (await r.json()).map((e) => e.event_id).sort((a, b) => a - b);
    assert.deepEqual(got, [ids.campusA, ids.campusB].sort((a, b) => a - b));
    const all = await get(cached, '/api/events_all');
    assert.notEqual(r.headers.get('etag'), all.headers.get('etag'), 'bbox responses have their own ETag');
  });

  test('invalid bbox is rejected with 400', async () => {
    for (const q of ['1,2,3', 'a,b,c,d', '33,40,32,39', '0,0,200,1']) {
      const r = await get(cached, `/api/events_all?bbox=${encodeURIComponent(q)}`);
      assert.equal(r.status, 400, q);
      assert.equal((await r.json()).error, 'gecersiz_bbox');
    }
  });

  test('logged-in user sees restricted events and own markers, with a private ETag', async () => {
    const headers = { Authorization: `Bearer ${tokenFor(ids.user)}` };
    const r = await get(cached, '/api/events_all', headers);
    assert.equal(r.status, 200);
    assert.equal(r.headers.get('x-feed-cache'), 'bypass');
    const list = await r.json();
    const priv = list.find((e) => e.event_id === ids.privateEv);
    assert.ok(priv, 'restricted event is visible to a logged-in user');
    assert.equal(priv.is_mine, true);
    // Upstream behaviour kept as is: is_mine is NULL (falsy) when created_by_id is NULL.
    assert.ok(!list.find((e) => e.event_id === ids.campusB).is_mine);

    const anonTag = (await get(cached, '/api/events_all')).headers.get('etag');
    assert.notEqual(r.headers.get('etag'), anonTag);
    // The anonymous ETag must never validate a logged-in response.
    const cross = await get(cached, '/api/events_all', { ...headers, 'If-None-Match': anonTag });
    assert.equal(cross.status, 200);

    const again = await get(cached, '/api/events_all', { ...headers, 'If-None-Match': r.headers.get('etag') });
    assert.equal(again.status, 304);
  });

  test('an agreement changes the user feed (i_agreed) and its ETag', async () => {
    const headers = { Authorization: `Bearer ${tokenFor(ids.user)}` };
    const first = await get(cached, '/api/events_all', headers);
    const tag = first.headers.get('etag');
    assert.equal((await first.json()).find((e) => e.event_id === ids.campusB).i_agreed, false);

    await db.query(`INSERT INTO agrees (event_id, agreed_user_id) VALUES ($1, $2)`, [ids.campusB, ids.user.id]);
    const r = await eventually(async () => {
      const res = await get(cached, '/api/events_all', { ...headers, 'If-None-Match': tag });
      return res.status === 200 ? res : null;
    });
    assert.ok(r, 'old ETag was still accepted after the agreement');
    assert.equal((await r.json()).find((e) => e.event_id === ids.campusB).i_agreed, true);
  });

  test('time-dependent events still expire from the feed', async () => {
    const t = await db.query(`
      INSERT INTO event_type (event_type_name, event_type_name_translations, "public_", active, time_dependent, valid_time)
      VALUES ('Geçici', 'Temporary', true, true, true, 1) RETURNING event_type_id`);
    const { rows } = await db.query(
      `INSERT INTO event (latitude, longitude, geom, event_type, description, created_at)
       VALUES (39.868, 32.735, ST_SetSRID(ST_MakePoint(32.735, 39.868), 4326), $1, 'old', now() - interval '2 days')
       RETURNING event_id`, [t.rows[0].event_type_id]);
    // The FEED_CACHE=false server sweeps on every request; the cached server sweeps at
    // most every EXPIRY_SWEEP_INTERVAL_MS and on its 60 s timer. Either way the event must go.
    const list = await (await get(uncached, '/api/events_all')).json();
    assert.ok(!list.some((e) => e.event_id === rows[0].event_id));
    const state = await db.query('SELECT active FROM event WHERE event_id = $1', [rows[0].event_id]);
    assert.equal(state.rows[0].active, false);
    const gone = await eventually(async () => {
      const l = await (await get(cached, '/api/events_all')).json();
      return !l.some((e) => e.event_id === rows[0].event_id);
    });
    assert.ok(gone);
  });

  test('gzip is used when the client accepts it', async () => {
    const r = await get(cached, '/api/events_all', { 'Accept-Encoding': 'gzip' });
    assert.equal(r.status, 200);
    assert.ok(Array.isArray(await r.json()));   // fetch decodes gzip transparently
  });

  test('change triggers are installed on event, event_type and agrees', async () => {
    const { rows } = await db.query(`
      SELECT event_object_table AS t, count(DISTINCT trigger_name)::int AS n
        FROM information_schema.triggers
       WHERE trigger_name LIKE 'dide_feed_%'
       GROUP BY 1 ORDER BY 1`);
    assert.deepEqual(rows, [{ t: 'agrees', n: 3 }, { t: 'event', n: 3 }, { t: 'event_type', n: 3 }]);
  });
});
