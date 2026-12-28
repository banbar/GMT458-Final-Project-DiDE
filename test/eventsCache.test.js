const test = require('node:test');
const assert = require('node:assert/strict');
const zlib = require('node:zlib');
const { parseBbox, createResponseCache } = require('../lib/eventsCache');

test('parseBbox: a missing parameter means "no filter"', () => {
  assert.equal(parseBbox(undefined), null);
  assert.equal(parseBbox(''), null);
});

test('parseBbox: reads a valid box', () => {
  assert.deepEqual(parseBbox('32.7,39.8,32.8,39.9'), {
    minLng: 32.7, minLat: 39.8, maxLng: 32.8, maxLat: 39.9,
  });
});

test('parseBbox: rejects malformed boxes', () => {
  for (const bad of ['1,2,3', '1,2,3,x', '1,,3,4', '5,1,2,3', '-181,0,1,1', '0,0,1,91', '0,0,1,1;DROP TABLE event']) {
    assert.throws(() => parseBbox(bad), RangeError, bad);
  }
});

test('cache: builds once until the TTL expires', async () => {
  let time = 0;
  let builds = 0;
  const cache = createResponseCache({ ttlMs: 100, now: () => time });
  const build = async () => [{ n: ++builds }];

  const first = await cache.get(build);
  assert.equal((await cache.get(build)).etag, first.etag);
  assert.equal(builds, 1);
  assert.equal(zlib.gunzipSync(first.gz).toString(), first.json);

  time = 100;
  await cache.get(build);
  assert.equal(builds, 2);
});

test('cache: simultaneous requests share one build', async () => {
  let builds = 0;
  const cache = createResponseCache({ ttlMs: 100 });
  const build = async () => { builds += 1; return []; };
  await Promise.all([cache.get(build), cache.get(build), cache.get(build)]);
  assert.equal(builds, 1);
});

test('cache: a list built while an event was written is not kept', async () => {
  const cache = createResponseCache({ ttlMs: 1000 });
  let release;
  const slow = cache.get(() => new Promise((resolve) => { release = () => resolve(['old']); }));
  cache.clear();
  const after = cache.get(async () => ['new']);
  release();
  await slow;
  assert.equal((await after).json, '["new"]');
  assert.equal((await cache.get(async () => ['unused'])).json, '["new"]');
});

test('cache: a failed build is not remembered', async () => {
  const cache = createResponseCache({ ttlMs: 1000 });
  await assert.rejects(cache.get(async () => { throw new Error('db down'); }));
  assert.equal((await cache.get(async () => [1])).json, '[1]');
});
