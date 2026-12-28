// Checks a running DiDE server:  node test/smoke.mjs http://localhost:3000
import assert from 'node:assert/strict';

const base = process.argv[2] || 'http://localhost:3000';
const get = (path, headers) => fetch(base + path, { headers });

assert.equal(await (await get('/health')).text(), 'OK');
assert.equal((await get('/')).status, 200);
assert.equal((await get('/api/config')).status, 200);

const res = await get('/api/events_all');
assert.equal(res.status, 200);
const all = await res.json();
assert.ok(all.length > 0, 'the demo database should contain events');
assert.ok(all.every((e) => e.event_type_public && e.created_by_username === null),
  'visitors must only receive public events without user names');

const box = [32.730, 39.862, 32.738, 39.869];
const inside = await (await get(`/api/events_all?bbox=${box}`)).json();
const expected = all.filter((e) => e.longitude >= box[0] && e.longitude <= box[2]
  && e.latitude >= box[1] && e.latitude <= box[3]);
assert.deepEqual(inside.map((e) => e.event_id), expected.map((e) => e.event_id));
assert.ok(inside.length > 0 && inside.length < all.length);

assert.equal((await get('/api/events_all?bbox=1,2,3')).status, 400);
assert.equal((await get('/api/me')).status, 401);

const etag = res.headers.get('etag');
if (etag?.startsWith('"e-')) { // the cache is on
  assert.equal((await get('/api/events_all', { 'If-None-Match': etag })).status, 304);
}
console.log(`Smoke test passed: ${all.length} events, ${inside.length} inside the bbox`);
