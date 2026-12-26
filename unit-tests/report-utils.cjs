'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  reportLocationError,
  isContributionWithinRange,
  checkBoundary,
  publicEventTypes,
  personalCsv
} = require('../report-utils');

const now = Date.UTC(2026, 11, 26, 10, 0, 0);
const position = { latitude: 39.9334, longitude: 32.8597, accuracy: 5, timestamp: now };
const latitudeAt = metres => position.latitude + (metres / 6371000) * (180 / Math.PI);
const locationRequired = 'A current device location is required.';
const outsideRadius = 'The point must be within 25 metres of your current location.';
const logger = { error() {}, warn() {} };
const errorMessage = (_req, key) => key;

function response() {
  return {
    statusCode: 200,
    headers: {},
    body: undefined,
    status(code) { this.statusCode = code; return this; },
    set(name, value) { this.headers[name] = value; return this; },
    json(body) { this.body = body; return this; },
    send(body) { this.body = body; return this; }
  };
}

test('a report at the device location is accepted', () => {
  assert.equal(reportLocationError(position, position.latitude, position.longitude, 'en', now), null);
});

test('a report 24.9 metres away is accepted', () => {
  assert.equal(reportLocationError(position, latitudeAt(24.9), position.longitude, 'en', now), null);
});

test('a report 25.1 metres away is rejected', () => {
  assert.equal(reportLocationError(position, latitudeAt(25.1), position.longitude, 'en', now), outsideRadius);
});

test('a distant report returns the Turkish error when requested', () => {
  assert.equal(reportLocationError(position, latitudeAt(30), position.longitude, 'tr', now),
    'Nokta mevcut konumunuzdan en fazla 25 metre uzakta olabilir.');
});

test('a report without device coordinates is rejected', () => {
  assert.equal(reportLocationError(undefined, position.latitude, position.longitude, 'en', now), locationRequired);
});

test('a position older than 60 seconds is rejected', () => {
  assert.equal(reportLocationError({ ...position, timestamp: now - 60001 },
    position.latitude, position.longitude, 'en', now), locationRequired);
});

test('invalid coordinates or accuracy are rejected', () => {
  for (const invalid of [
    { ...position, latitude: 91 },
    { ...position, longitude: 181 },
    { ...position, accuracy: -1 },
    { ...position, accuracy: NaN }
  ]) {
    assert.equal(reportLocationError(invalid, position.latitude, position.longitude, 'en', now), locationRequired);
  }
  assert.equal(reportLocationError(position, NaN, position.longitude, 'en', now), locationRequired);
});

test('contributions at or within 25 metres are allowed', () => {
  for (const distance of [0, 13.4, 25, '25']) assert.equal(isContributionWithinRange(distance), true);
});

test('contributions outside the radius or without a distance are rejected', () => {
  for (const distance of [25.01, '26', null, undefined, NaN, Infinity]) {
    assert.equal(isContributionWithinRange(distance), false);
  }
});

function boundaryOptions(query, mode = 'file') {
  return {
    mode,
    pool: { query },
    polygonTable: 'test_grid',
    boundaryTable: 'dide_boundary',
    assertSafeIdent: name => name,
    logger
  };
}

test('the boundary check accepts a point contained in the geometry', async () => {
  let call;
  const options = boundaryOptions(async (sql, params) => {
    call = { sql, params };
    return { rowCount: 1 };
  });
  assert.equal(await checkBoundary(32.8597, 39.9334, options), true);
  assert.match(call.sql, /FROM public\.dide_boundary/);
  assert.match(call.sql, /ST_Contains/);
  assert.match(call.sql, /ST_MakePoint\(\$1,\$2\),4326/);
  assert.deepEqual(call.params, [32.8597, 39.9334]);
});

test('the boundary check rejects a point outside the geometry', async () => {
  const options = boundaryOptions(async () => ({ rowCount: 0 }));
  assert.equal(await checkBoundary(29, 41, options), false);
});

test('invalid coordinates do not trigger a boundary query', async () => {
  let calls = 0;
  const options = boundaryOptions(async () => { calls++; return { rowCount: 1 }; });
  assert.equal(await checkBoundary(NaN, 39.9334, options), false);
  assert.equal(calls, 0);
});

test('intersection mode checks both spatial layers', async () => {
  let sql;
  const options = boundaryOptions(async q => { sql = q; return { rowCount: 0 }; }, 'intersection');
  assert.equal(await checkBoundary(32.8597, 39.9334, options), false);
  assert.match(sql, /FROM public\.test_grid/);
  assert.match(sql, /AND EXISTS/);
  assert.match(sql, /FROM public\.dide_boundary/);
});

test('a boundary query failure uses the existing permissive fallback', async () => {
  let warnings = 0;
  const options = boundaryOptions(async () => { throw new Error('Query failed'); });
  options.logger = { warn() { warnings++; } };
  assert.equal(await checkBoundary(32.8597, 39.9334, options), true);
  assert.equal(warnings, 1);
});

test('the public API returns event categories and filters active public types', async () => {
  let sql;
  const rows = [{ event_type_id: 1, event_type_name: 'Çöp Kutusu', public: true }];
  const pool = { async query(q) { sql = q; return { rows }; } };
  const res = response();
  await publicEventTypes({}, res, pool, errorMessage, logger);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body, rows);
  assert.match(sql, /FROM event_type/);
  assert.match(sql, /COALESCE\(active,true\)=true/);
  assert.match(sql, /COALESCE\("public_",false\)=true/);
});

test('the public API returns a server error when its query fails', async () => {
  const pool = { async query() { throw new Error('Query failed'); } };
  const res = response();
  await publicEventTypes({}, res, pool, errorMessage, logger);
  assert.equal(res.statusCode, 500);
  assert.equal(res.body.error, 'sunucu_hatasi');
});

const header = 'event_id,event_type_name,description,latitude,longitude,created_at,active,num_agrees';
const request = { user: { id: 15, role: 'user', username: 'test_user' } };
const row = {
  event_id: 1,
  event_type_name: 'Çöp Kutusu',
  description: 'A bin, near "the park"',
  latitude: 39.9334,
  longitude: 32.8597,
  created_at: new Date(now),
  active: true,
  num_agrees: 2
};

test('personal CSV includes active and inactive reports without a location filter', async () => {
  let call;
  const rows = [row, { ...row, event_id: 2, active: false, description: null }];
  const pool = { async query(sql, params) { call = { sql, params }; return { rows }; } };
  const res = response();
  await personalCsv(request, res, pool, errorMessage, logger);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(call.params, [15]);
  assert.match(call.sql, /WHERE o\.created_by_id = \$1 ORDER BY o\.event_id/);
  assert.doesNotMatch(call.sql, /ST_Distance|ST_DWithin/);
  assert.equal(res.headers['Content-Type'], 'text/csv; charset=utf-8');
  assert.match(res.headers['Content-Disposition'], /^attachment; filename="dide_test_user_\d{4}-\d{2}-\d{2}\.csv"$/);
  assert.equal(res.body.split('\r\n')[0], '\uFEFF' + header);
  assert.ok(res.body.includes('"1","Çöp Kutusu","A bin, near ""the park""","39.9334","32.8597","2026-12-26T10:00:00.000Z","true","2"'));
  assert.ok(res.body.includes('"2","Çöp Kutusu","","39.9334","32.8597","2026-12-26T10:00:00.000Z","false","2"'));
});

test('CSV escapes values that could be interpreted as spreadsheet formulas', async () => {
  const rows = [{ ...row, description: '=1+1' }];
  const res = response();
  await personalCsv(request, res, { async query() { return { rows }; } }, errorMessage, logger);
  assert.ok(res.body.includes('"\'=1+1"'));
});

test('an empty personal export contains the CSV header', async () => {
  const res = response();
  await personalCsv(request, res, { async query() { return { rows: [] }; } }, errorMessage, logger);
  assert.equal(res.body, '\uFEFF' + header + '\r\n');
});

test('personal CSV rejects unsupported roles before querying the database', async () => {
  let calls = 0;
  const res = response();
  await personalCsv({ user: { role: 'supervisor' } }, res,
    { async query() { calls++; return { rows: [] }; } }, errorMessage, logger);
  assert.equal(calls, 0);
  assert.equal(res.statusCode, 403);
  assert.equal(res.body.error, 'yetkisiz');
});

test('personal CSV reports a database error', async () => {
  const res = response();
  await personalCsv(request, res, { async query() { throw new Error('Query failed'); } }, errorMessage, logger);
  assert.equal(res.statusCode, 500);
  assert.equal(res.body.error, 'veritabani_hatasi');
});
