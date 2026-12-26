'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const baseUrl = process.env.TEST_BASE_URL || 'http://localhost:3000';
const get = path => fetch(new URL(path, baseUrl), { signal: AbortSignal.timeout(10000) });

test('the running application serves its homepage', async () => {
  const res = await get('/');
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type') || '', /text\/html/);
  const html = await res.text();
  assert.ok(html.includes('href="/index.css"'));
  assert.ok(html.includes('leaflet/dist/leaflet.css'));
});

test('the running API returns the five Ankara event categories', async () => {
  const res = await get('/api/public/event_types');
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type') || '', /application\/json/);
  const rows = await res.json();
  assert.ok(Array.isArray(rows));
  const names = rows.map(row => row.event_type_name).sort();
  assert.deepEqual(names, ['Çöp Kutusu', 'Geri Dönüşüm Kutusu', 'Çöp Yığını', 'Bozuk Kaldırım', 'Kedi Evi'].sort());
  assert.ok(rows.every(row => row.public === true && row.is_point === true));
});
