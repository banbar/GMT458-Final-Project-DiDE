'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { parseHotspotQuery, buildHotspotQuery, createCache } = require('../lib/hotspots');

test('defaults are used when no parameter is given', () => {
  assert.deepEqual(parseHotspotQuery({}).params,
    { eps: 250, minpts: 5, types: undefined, from: undefined, to: undefined });
});

test('invalid parameters are refused and named', () => {
  const cases = [
    [{ eps: '0' }, 'eps'], [{ eps: '5001' }, 'eps'], [{ eps: 'abc' }, 'eps'], [{ eps: ['100', '200'] }, 'eps'],
    [{ minpts: '1' }, 'minpts'], [{ minpts: '3.5' }, 'minpts'],
    [{ event_type: '1;DROP TABLE event' }, 'event_type'], [{ event_type: '1,,2' }, 'event_type'],
    [{ from: '2026-02-30' }, 'from'], [{ to: '22.12.2026' }, 'to'],
    [{ from: '2026-12-20', to: '2026-12-01' }, 'to']
  ];
  for (const [query, name] of cases) assert.equal(parseHotspotQuery(query).invalid, name, JSON.stringify(query));
});

test('eps accepts its boundary values 10 and 5000 and nothing outside them', () => {
  assert.equal(parseHotspotQuery({ eps: '10' }).params.eps, 10);
  assert.equal(parseHotspotQuery({ eps: '5000' }).params.eps, 5000);
  assert.equal(parseHotspotQuery({ eps: '9.99' }).invalid, 'eps');
  assert.equal(parseHotspotQuery({ eps: '5000.01' }).invalid, 'eps');
});

test('event types are de-duplicated and sorted, so equal searches share a cache entry', () => {
  assert.deepEqual(parseHotspotQuery({ event_type: '3,1,3' }).params.types, [1, 3]);
});

test('filters are passed as values and never written into the SQL text', () => {
  const { text, values } = buildHotspotQuery(
    parseHotspotQuery({ eps: '321', event_type: '987', from: '2026-01-02', to: '2026-03-04' }).params);
  assert.deepEqual(values, [321, 5, [987], '2026-01-02', '2026-03-04']);
  assert.doesNotMatch(text, /321|987|2026/);
});

test('cache shares a running query, expires, and forgets failures', async () => {
  let time = 0, calls = 0;
  const cache = createCache(1000, () => time);
  const compute = async () => ++calls;
  const a = cache.get('k', compute), b = cache.get('k', compute);
  assert.deepEqual([a.hit, b.hit, await a.value, await b.value], [false, true, 1, 1]);
  time = 1000;
  assert.equal(await cache.get('k', compute).value, 2);
  await assert.rejects(cache.get('bad', async () => { throw new Error('db'); }).value);
  assert.equal(cache.get('bad', compute).hit, false);
});

test('cache is off when the lifetime is 0', () => {
  const cache = createCache(0);
  cache.get('k', async () => 1);
  assert.equal(cache.get('k', async () => 1).hit, false);
});
