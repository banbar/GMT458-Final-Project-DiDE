// Integration tests: real server + PostGIS. The database "dide_test" is DROPPED and created again on
// every run; no other database is touched. Connection: PGHOST, PGPORT, PGUSER, PGPASSWORD.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { Client } = require('pg');
const jwt = require('jsonwebtoken');

const ROOT = path.join(__dirname, '..');
const DB = 'dide_test';
const PORT = Number(process.env.TEST_PORT || 3199);
const BASE = `http://127.0.0.1:${PORT}`;
const JWT_SECRET = 'test-only-secret-test-only-secret';
// Every setting is given here, so a local .env cannot change the result
const ENV = {
  ...process.env, PORT: String(PORT), PGDATABASE: DB, JWT_SECRET, EMAIL_ENCRYPTION_KEY: 'test-only-key-test-only-key-1234',
  CORS_ORIGIN: BASE, CASE_STUDY: 'Hacettepe', restrictGNSS: 'false', OPEN_DATA: 'true', DEFAULT_LANG: 'TR',
  EVENT_TYPE_VALIDITY_UNITS: 'days', OSRM_AUTOSTART: 'false', AGGREGATION_LAYER: '', BUFFER_RADIUS: '',
  EVENT_SUBMIT_INTERVAL_HOURS: '', COOLDOWN: '', DUPLICATE_FALLBACK_M: '', DUPLICATE_MAX_ACCURACY_M: ''
};

const LAT = 39.866, LNG = 32.734;
const M = 1 / 111035;                                   // about one metre of latitude in degrees
const token = (id, role, username) => 'Bearer ' + jwt.sign({ sub: id, role, username }, JWT_SECRET, { expiresIn: '1h' });
const USER = token(1, 'user', 'u1'), USER2 = token(2, 'user', 'u2'), SUP = token(3, 'supervisor', 's1');
let db, server, output = '';

async function api(method, url, body, auth) {
  const r = await fetch(BASE + url, {
    method, signal: AbortSignal.timeout(10000),
    headers: { 'Content-Type': 'application/json', ...(auth && { Authorization: auth }) },
    body: body && JSON.stringify(body)
  });
  return { status: r.status, body: await r.json().catch(() => null) };
}
const gps = (type, north, accuracy, extra) => ({ event_type: type, latitude: LAT + north * M, longitude: LNG,
  location_source: 'gps', location_accuracy: accuracy, ...extra });
const submit = async (payload, auth = USER) => {
  const r = await api('POST', '/api/submit_olay', payload, auth);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return r.body.event_id;
};
const event = async (id) => (await db.query('SELECT * FROM event WHERE event_id=$1', [id])).rows[0];
const measurements = async (id) => (await db.query(
  'SELECT *, ST_Y(geom) AS lat FROM event_measurement WHERE event_id=$1 ORDER BY measurement_id', [id])).rows;
let typeNo = 0;
async function newType(duplicateCheck) {                // a new type per test keeps the tests independent
  typeNo++;
  const r = await api('POST', '/api/admin/event_types', { event_type_name: `tur${typeNo}`,
    event_type_name_translations: `type${typeNo}`, public: true, duplicate_check: duplicateCheck }, SUP);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return r.body.created.event_type_id;
}

test.before(async () => {
  const admin = new Client({ database: 'postgres' });
  await admin.connect();
  await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
  await admin.query(`CREATE DATABASE ${DB}`);
  await admin.end();
  db = new Client({ database: DB });
  await db.connect();
  const sql = fs.readFileSync(path.join(ROOT, 'docs/initial_setup/1_database_tables.sql'), 'utf8');
  await db.query(sql);
  await db.query(sql);                                  // must be safe to run again
  await db.query(`INSERT INTO users(username, password_hash, role, email_verified, is_verified, is_active)
    VALUES ('u1','x','user',true,true,true), ('u2','x','user',true,true,true), ('s1','x','supervisor',true,true,true)`);
  server = spawn(process.execPath, ['index.js'], { cwd: ROOT, env: ENV });
  server.stdout.on('data', d => { output += d; });
  server.stderr.on('data', d => { output += d; });
  for (let i = 0; i < 100; i++) {
    if (server.exitCode !== null) break;
    try { if ((await api('GET', '/api/config')).status === 200) return; } catch {}
    await new Promise(r => setTimeout(r, 200));
  }
  throw new Error('server did not start:\n' + output);
});
test.after(async () => {
  server?.kill();
  await db?.end();
});

test('an uploaded photo missing on the disk is restored from the database', async () => {
  const data = Buffer.from('89504e470d0a1a0a', 'hex');
  const form = new FormData();
  form.append('files', new Blob([data], { type: 'image/png' }), 'a.png');
  const r = await fetch(BASE + '/api/upload/photo', { method: 'POST', headers: { Authorization: USER }, body: form });
  assert.equal(r.status, 200);
  const { url } = await r.json();
  const file = path.join(ROOT, 'public', url);
  try {
    fs.unlinkSync(file);                                // what a restart does on a server without a persistent disk
    const photo = await fetch(BASE + url);
    assert.equal(photo.status, 200);
    assert.deepEqual(Buffer.from(await photo.arrayBuffer()), data);
  } finally {
    fs.rmSync(file, { force: true });
  }
  assert.equal((await fetch(BASE + '/uploads/none.png')).status, 404);
});

test('geometry and geography indexes both exist', async () => {
  let rows = [];
  for (let i = 0; i < 50 && rows.length < 2; i++) {      // created in the background after start-up
    ({ rows } = await db.query(`SELECT indexdef FROM pg_indexes WHERE tablename='event' AND indexdef ILIKE '%gist%'`));
    if (rows.length < 2) await new Promise(r => setTimeout(r, 100));
  }
  assert.equal(rows.length, 2);
  assert.equal(rows.filter(r => r.indexdef.includes('geography')).length, 1);
});

test('repeatable type: no check, no measurement, normal submission', async () => {
  const ty = await newType(false);
  const id = await submit(gps(ty, 0, 5));
  assert.equal((await api('POST', '/api/duplicates/check', gps(ty, 0, 5), USER2)).body.status, 'skipped');
  assert.equal((await measurements(id)).length, 0);
  assert.equal((await api('POST', `/api/event/${id}/measurement`, gps(ty, 0, 5), USER2)).status, 409);
  await submit(gps(ty, 0, 5), USER2);
  const pairs = (await api('GET', '/api/admin/duplicates', null, SUP)).body.pairs;
  assert.ok(!pairs.some(p => p.a.event_id === id));
});

test('check: suspect, none, uncertain, fallback and other types', async () => {
  const ty = await newType(true), other = await newType(true);
  const id = await submit(gps(ty, 0, 4));
  const check = async (p) => (await api('POST', '/api/duplicates/check', p, USER2)).body;
  const near = await check(gps(ty, 4, 3));
  assert.equal(near.status, 'suspect');
  assert.equal(near.candidates[0].event_id, id);
  assert.equal(near.candidates[0].threshold_m, 5);
  assert.ok(Math.abs(near.candidates[0].distance_m - 4) < 0.1);
  assert.equal((await check(gps(ty, 6, 3))).status, 'none');
  assert.equal((await check(gps(ty, 4, 80))).status, 'uncertain');
  assert.equal((await check(gps(ty, 9, null, { location_source: 'manual' }))).status, 'suspect');
  assert.equal((await check(gps(ty, 11, null, { location_source: 'manual' }))).status, 'none');
  assert.equal((await check(gps(other, 0, 5))).status, 'none');
  assert.equal((await api('POST', '/api/duplicates/check', gps(ty, 0, 5))).status, 401);
});

test('submission is never blocked, even next to an existing record', async () => {
  const ty = await newType(true);
  const a = await submit(gps(ty, 0, 5)), b = await submit(gps(ty, 0, 5), USER2);
  assert.notEqual(a, b);
  assert.equal((await event(a)).active, true);
  assert.equal((await event(b)).active, true);
});

test('"Same": measurement and photo are added, location is the weighted mean', async () => {
  const ty = await newType(true);
  const id = await submit(gps(ty, 0, 3, { photo_urls: ['/uploads/a.jpg'] }));
  const before = (await db.query('SELECT count(*)::int n FROM event')).rows[0].n;
  const points = (await db.query('SELECT posts_point FROM users WHERE id=1')).rows[0].posts_point;
  const r = await api('POST', `/api/event/${id}/measurement`, gps(ty, 5, 6, { photo_urls: ['/uploads/b.jpg'] }), USER2);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.measurements, 2);
  const e = await event(id);
  assert.ok(Math.abs((e.latitude - LAT) / M - 1) < 1e-3);            // (0/9 + 5/36) / (1/9 + 1/36) = 1 m
  assert.ok(Math.abs(e.location_accuracy - 1 / Math.sqrt(1 / 9 + 1 / 36)) < 1e-9);
  assert.deepEqual(JSON.parse(e.photo_urls), ['/uploads/a.jpg', '/uploads/b.jpg']);
  const ms = await measurements(id);
  assert.deepEqual(ms.map(m => [m.added_by_name, m.location_accuracy, m.location_source]), [['u1', 3, 'gps'], ['u2', 6, 'gps']]);
  assert.equal((await db.query('SELECT count(*)::int n FROM event')).rows[0].n, before);
  assert.equal((await db.query('SELECT posts_point FROM users WHERE id=1')).rows[0].posts_point, points);
});

test('a manual measurement is stored but does not move the location', async () => {
  const ty = await newType(true);
  const id = await submit(gps(ty, 0, 5));
  const r = await api('POST', `/api/event/${id}/measurement`, gps(ty, 8, null, { location_source: 'manual' }), USER2);
  assert.equal(r.status, 200);
  const e = await event(id);
  assert.ok(Math.abs(e.latitude - LAT) < 1e-9);
  assert.equal(e.location_accuracy, 5);
  assert.equal((await measurements(id)).length, 2);
});

test('a far measurement cannot move an event', async () => {
  const ty = await newType(true);
  const id = await submit(gps(ty, 0, 5));
  assert.equal((await api('POST', `/api/event/${id}/measurement`, gps(ty, 300, 1), USER2)).status, 409);
  assert.equal((await measurements(id)).length, 1);
});

test('editing the location also corrects the first measurement', async () => {
  const ty = await newType(true);
  const id = await submit(gps(ty, 0, 5));
  const p = gps(ty, 20, 4);
  assert.equal((await api('PATCH', `/api/event/${id}`, p, USER)).status, 200);
  const [m] = await measurements(id);
  assert.ok(Math.abs(m.lat - p.latitude) < 1e-9);
  assert.equal(m.location_accuracy, 4);
});

test('supervisor list, reject and merge (deactivated, not deleted)', async () => {
  const ty = await newType(true);
  const a = await submit(gps(ty, 0, 5, { photo_urls: ['/uploads/1.jpg'] }));
  const b = await submit(gps(ty, 3, 5, { photo_urls: ['/uploads/2.jpg'] }), USER2);
  const c = await submit(gps(ty, -6, 5), USER2);
  const far = await submit(gps(ty, 60, 5), USER2);
  const poor = await submit(gps(ty, 0, 90), USER2);
  const list = async () => (await api('GET', '/api/admin/duplicates', null, SUP)).body.pairs
    .filter(p => [a, b, c, far, poor].includes(p.a.event_id)).map(p => [p.a.event_id, p.b.event_id]).sort();
  assert.deepEqual(await list(), [[a, b], [a, c]]);      // b-c: 9 m > 7.07 m; "poor" is worse than 50 m
  assert.equal((await api('GET', '/api/admin/duplicates', null, USER)).status, 403);

  const review = (x, y, decision, auth = SUP) => api('POST', '/api/admin/duplicates/review', { event_id_a: x, event_id_b: y, decision }, auth);
  assert.equal((await review(a, c, 'rejected', USER)).status, 403);
  assert.equal((await review(a, c, 'rejected')).status, 200);
  assert.equal((await event(c)).active, true);
  assert.deepEqual(await list(), [[a, b]]);

  assert.equal((await review(b, a, 'merged')).body.kept_event_id, a);
  const kept = await event(a), dropped = await event(b);
  assert.equal(kept.active, true);
  assert.equal(dropped.active, false);
  assert.equal(dropped.deactivated_by_name, 's1');
  assert.deepEqual(JSON.parse(kept.photo_urls), ['/uploads/1.jpg', '/uploads/2.jpg']);
  assert.ok(Math.abs((kept.latitude - LAT) / M - 1.5) < 1e-3);
  assert.equal((await measurements(a)).length, 2);
  assert.equal((await measurements(b)).length, 1);
  assert.equal((await review(a, b, 'merged')).status, 404);
});

test('icon of an event type: saved, returned with the events, validated and removable', async () => {
  const name = `ikon${Date.now()}`;
  const add = (icon_key, i) => api('POST', '/api/admin/event_types', { event_type_name: name + i,
    event_type_name_translations: name + i, public: true, icon_key }, SUP);
  const made = await add('bench', 1);
  assert.equal(made.body.created.icon_key, 'bench');
  assert.equal((await add(undefined, 2)).body.created.icon_key, null);
  for (const bad of ['tree', '../bench', 5, ['bench']]) assert.equal((await add(bad, 3)).status, 400);

  const ty = made.body.created.event_type_id;
  const id = await submit(gps(ty, 0, 5));
  const patch = (body) => api('PATCH', `/api/admin/event_type/${ty}`, body, SUP);
  const shown = async () => {
    const all = (await api('GET', '/api/events_all', null, USER2)).body.find(e => e.event_id === id);
    const mine = (await api('GET', '/api/me/posts', null, USER)).body.posts.find(e => e.event_id === id);
    const type = (await api('GET', '/api/event_types', null, SUP)).body.find(t => t.event_type_id === ty);
    assert.equal(mine.icon_key, all.icon_key);
    assert.equal(type.icon_key, all.icon_key);
    return all.icon_key;
  };
  assert.equal(await shown(), 'bench');
  assert.equal((await patch({ icon_key: 'trash-bin' })).status, 200);
  assert.equal(await shown(), 'trash-bin');
  assert.equal((await patch({ public: true })).status, 200);         // not sent = not changed
  assert.equal((await patch({ icon_key: 'tree' })).status, 400);
  assert.equal(await shown(), 'trash-bin');
  assert.equal((await patch({ icon_key: null })).status, 200);
  assert.equal(await shown(), null);
});

test('SQL rule of the supervisor list equals classifyPair', async () => {
  const { classifyPair } = require('../duplicate_detection');
  const ty = await newType(true);
  const accs = [2, 7, 15, 45, 60, null], ids = [];
  for (let i = 0; i < 18; i++) {
    const acc = accs[i % accs.length];
    ids.push(await submit(gps(ty, (i * 7) % 40, acc, acc == null ? { location_source: 'manual' } : {}), i % 2 ? USER : USER2));
  }
  const { rows } = await db.query(`SELECT a.event_id a, b.event_id b, ST_Distance(a.geom::geography, b.geom::geography) d,
      a.location_accuracy a1, b.location_accuracy a2
    FROM event a JOIN event b ON a.event_id < b.event_id WHERE a.event_type=$1 AND b.event_type=$1`, [ty]);
  const expected = rows.filter(r => classifyPair(r.d, r.a1, r.a2).status === 'suspect').map(r => `${r.a}-${r.b}`).sort();
  const got = (await api('GET', '/api/admin/duplicates', null, SUP)).body.pairs
    .filter(p => ids.includes(p.a.event_id)).map(p => `${p.a.event_id}-${p.b.event_id}`).sort();
  assert.ok(expected.length > 10);
  assert.deepEqual(got, expected);
});
