// Integration tests for the GMT458 contribution: viewport (bbox) loading, grid clustering
// and the related validation of /api/events_all.
// They run against a live server (BASE_URL, default http://localhost:3000) whose database
// was seeded with performance/seed_events.sql (synthetic events inside Ankara).
// Run:  npm test      (uses Node's built-in test runner, no extra packages)
import { test } from 'node:test';
import assert from 'node:assert/strict';

const BASE = process.env.BASE_URL || 'http://localhost:3000';
const ANKARA = '32.50,39.80,33.00,40.10';     // whole seeded area
const STREET = '32.70,39.95,32.78,39.99';     // small street-level view inside it

async function get(path) {
  const res = await fetch(BASE + path);
  const body = await res.json().catch(() => null);
  return { status: res.status, body };
}

test('config exposes the viewportLoading flag', async () => {
  const { status, body } = await get('/api/config');
  assert.equal(status, 200);
  assert.equal(typeof body.viewportLoading, 'boolean');
});

test('without bbox the endpoint still returns every event (backwards compatible)', async () => {
  const { status, body } = await get('/api/events_all');
  assert.equal(status, 200);
  assert.ok(Array.isArray(body), 'response is an array');
  assert.ok(body.length > 0, 'seeded events are returned');
});

test('bbox returns only events inside the box', async () => {
  const all = await get('/api/events_all');
  const { status, body } = await get(`/api/events_all?bbox=${STREET}`);
  assert.equal(status, 200);
  assert.ok(Array.isArray(body));
  assert.ok(body.length > 0, 'the street view contains seeded events');
  assert.ok(body.length < all.body.length, 'fewer events than the whole data set');
  const [minLon, minLat, maxLon, maxLat] = STREET.split(',').map(Number);
  for (const e of body) {
    const lon = Number(e.longitude), lat = Number(e.latitude);
    assert.ok(lon >= minLon && lon <= maxLon && lat >= minLat && lat <= maxLat,
      `event ${e.event_id} (${lon}, ${lat}) is inside the bbox`);
  }
});

test('bbox gives the same events as filtering the full list', async () => {
  const all = await get('/api/events_all');
  const box = await get(`/api/events_all?bbox=${STREET}`);
  const [minLon, minLat, maxLon, maxLat] = STREET.split(',').map(Number);
  const expected = all.body
    .filter(e => e.longitude >= minLon && e.longitude <= maxLon && e.latitude >= minLat && e.latitude <= maxLat)
    .map(e => e.event_id).sort((a, b) => a - b);
  const got = box.body.map(e => e.event_id).sort((a, b) => a - b);
  assert.deepEqual(got, expected);
});

test('invalid bbox values are rejected with 400', async () => {
  for (const bad of ['abc', '1,2,3', '33,40,32,39', '32,39,200,40', '32,-95,33,40']) {
    const { status, body } = await get(`/api/events_all?bbox=${encodeURIComponent(bad)}`);
    assert.equal(status, 400, `bbox=${bad}`);
    assert.equal(body.error, 'invalid_bbox');
  }
});

test('too many events in view → grid clusters whose counts add up to the total', async () => {
  const { status, body } = await get(`/api/events_all?bbox=${ANKARA}&max=100`);
  assert.equal(status, 200);
  assert.equal(body.clustered, true);
  assert.ok(body.total > 100);
  assert.ok(Array.isArray(body.cells) && body.cells.length > 1);
  assert.ok(body.cells.length <= 17 * 17, 'at most one cell per grid square');
  const sum = body.cells.reduce((s, c) => s + c.count, 0);
  assert.equal(sum, body.total);
});

test('few events in view → individual points even when max is given', async () => {
  const { status, body } = await get(`/api/events_all?bbox=${STREET}&max=50000`);
  assert.equal(status, 200);
  assert.ok(Array.isArray(body));
});

test('max without bbox or out of range is rejected with 400', async () => {
  for (const q of ['max=100', `bbox=${STREET}&max=0`, `bbox=${STREET}&max=abc`]) {
    const { status, body } = await get(`/api/events_all?${q}`);
    assert.equal(status, 400, q);
    assert.equal(body.error, 'invalid_max');
  }
});

test('clusters carry the event-type mix, and its counts add up to the cluster count', async () => {
  const { body } = await get(`/api/events_all?bbox=${ANKARA}&max=100`);
  assert.equal(body.clustered, true);
  for (const c of body.cells) {
    assert.ok(Array.isArray(c.types), 'each cell has a types list');
    assert.equal(c.types.reduce((s, t) => s + t.count, 0), c.count);
  }
});

test('days filter returns only recent events, and fewer than without it', async () => {
  const all = await get(`/api/events_all?bbox=${STREET}`);
  const recent = await get(`/api/events_all?bbox=${STREET}&days=30`);
  assert.equal(recent.status, 200);
  assert.ok(recent.body.length < all.body.length, 'the date filter removes older events');
  const limit = Date.now() - 31 * 24 * 3600 * 1000;
  for (const e of recent.body) assert.ok(new Date(e.created_at).getTime() >= limit);
});

test('invalid filter values are rejected with 400', async () => {
  for (const [q, err] of [['types=1;DROP', 'invalid_types'], ['media=audio', 'invalid_media'], ['days=-3', 'invalid_days']]) {
    const { status, body } = await get(`/api/events_all?bbox=${STREET}&${q}`);
    assert.equal(status, 400, q);
    assert.equal(body.error, err);
  }
});
