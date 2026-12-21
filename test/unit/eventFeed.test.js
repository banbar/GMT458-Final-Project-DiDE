'use strict';
// Unit tests for lib/eventFeed.js (no database needed). Run: npm run test:unit
const test = require('node:test');
const assert = require('node:assert/strict');
const zlib = require('zlib');
const f = require('../../lib/eventFeed');

test('parseBbox: absent value means no filter', () => {
  assert.equal(f.parseBbox(undefined), null);
  assert.equal(f.parseBbox(''), null);
});

test('parseBbox: valid box', () => {
  assert.deepEqual(f.parseBbox('32.70, 39.85,32.75,39.90'),
    { minLng: 32.70, minLat: 39.85, maxLng: 32.75, maxLat: 39.90 });
});

test('parseBbox: rejects bad input', () => {
  for (const bad of ['1,2,3', 'a,b,c,d', '1,2,3,4,5', '10,10,5,20', '10,10,20,5',
                     '-181,0,0,1', '0,-91,1,0', '0,0,181,1', '0,0,1,91', ',1,2,3', 'NaN,0,1,1']) {
    const r = f.parseBbox(bad);
    assert.ok(r && r.error, `expected an error for "${bad}"`);
  }
  assert.ok(f.parseBbox(['1,2,3,4', '1,2,3,4']).error, 'repeated parameter');
});

test('makeEtag: stable for same input, different when any input changes', () => {
  const b = f.parseBbox('1,1,2,2');
  const a = f.makeEtag('5.1', 'anon', null);
  assert.equal(a, f.makeEtag('5.1', 'anon', null));
  assert.match(a, /^W\/"f5\.1-[A-Za-z0-9_-]{22}"$/);
  assert.notEqual(a, f.makeEtag('6.1', 'anon', null));
  assert.notEqual(a, f.makeEtag('5.1', 'u:1:ali:user', null));
  assert.notEqual(a, f.makeEtag('5.1', 'anon', b));
});

test('etagMatches: weak comparison, lists and *', () => {
  const tag = 'W/"f1-abc"';
  assert.equal(f.etagMatches('W/"f1-abc"', tag), true);
  assert.equal(f.etagMatches('"f1-abc"', tag), true);            // weak comparison
  assert.equal(f.etagMatches('"x", W/"f1-abc"', tag), true);
  assert.equal(f.etagMatches('*', tag), true);
  assert.equal(f.etagMatches('W/"f2-abc"', tag), false);
  assert.equal(f.etagMatches(undefined, tag), false);
  assert.equal(f.etagMatches('', tag), false);
});

test('FeedCache: LRU eviction and hit/miss counters', () => {
  const c = new f.FeedCache(2);
  c.set('a', 1); c.set('b', 2);
  assert.equal(c.get('a'), 1);         // a becomes most recent
  c.set('c', 3);                       // evicts b
  assert.equal(c.get('b'), undefined);
  assert.equal(c.get('c'), 3);
  assert.equal(c.size, 2);
  assert.equal(c.hits, 2);
  assert.equal(c.misses, 1);
  c.clear();
  assert.equal(c.size, 0);
});

test('buildEntry: JSON and gzip bodies hold the same rows', () => {
  const rows = [{ event_id: 1, description: 'Çukur' }, { event_id: 2, description: null }];
  const e = f.buildEntry(rows, 'W/"x"');
  assert.equal(e.count, 2);
  assert.deepEqual(JSON.parse(e.json), rows);
  assert.deepEqual(JSON.parse(zlib.gunzipSync(e.gzip)), rows);
});

test('singleFlight: concurrent callers share one execution', async () => {
  const run = f.singleFlight();
  let calls = 0;
  const work = () => new Promise((r) => setTimeout(() => { calls += 1; r(calls); }, 20));
  const results = await Promise.all([run('k', work), run('k', work), run('k', work)]);
  assert.deepEqual(results, [1, 1, 1]);
  assert.equal(calls, 1);
  assert.equal(await run('k', work), 2);        // a later call runs again
});

test('singleFlight: a failure is shared and then forgotten', async () => {
  const run = f.singleFlight();
  await assert.rejects(Promise.all([run('k', async () => { throw new Error('db down'); }),
                                    run('k', async () => 'never')]), /db down/);
  assert.equal(await run('k', async () => 'ok'), 'ok');
});

test('throttleAsync: runs at most once per interval and never twice at once', async () => {
  let t = 0;
  let runs = 0;
  const sweep = f.throttleAsync(async () => { runs += 1; await new Promise((r) => setTimeout(r, 10)); return 7; },
    1000, () => t);
  const [a, b] = await Promise.all([sweep(), sweep()]);   // second shares the in-flight run
  assert.deepEqual([a, b], [7, 7]);
  assert.equal(runs, 1);
  t = 500;  assert.equal(await sweep(), 0); assert.equal(runs, 1);   // inside the interval
  t = 1000; assert.equal(await sweep(), 7); assert.equal(runs, 2);   // interval passed
});

test('throttleAsync: a failing task does not throw to the request', async () => {
  const sweep = f.throttleAsync(async () => { throw new Error('boom'); }, 0);
  assert.equal(await sweep(), 0);
});

test('FeedVersion: bumps, readiness and max-age epoch', () => {
  let t = 0;
  const v = new f.FeedVersion({ maxAgeMs: 1000, now: () => t });
  assert.equal(v.ready, false);
  const v0 = v.current();
  v.setReady(true);                 // becoming ready bumps (nothing from before is trusted)
  assert.notEqual(v.current(), v0);
  const v1 = v.current();
  v.bump();
  assert.notEqual(v.current(), v1);
  const v2 = v.current();
  t = 999;  assert.equal(v.current(), v2);
  t = 1000; assert.notEqual(v.current(), v2);     // max age reached → new epoch
  v.setReady(false);
  assert.equal(v.ready, false);
});

test('feedTriggerSql: only plain table names are accepted', () => {
  assert.match(f.feedTriggerSql('event'), /CREATE TRIGGER dide_feed_event_ins AFTER INSERT ON public\.event/);
  assert.throws(() => f.feedTriggerSql('event; DROP TABLE users'), /invalid table name/);
});
