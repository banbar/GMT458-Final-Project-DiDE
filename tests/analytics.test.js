// tests/analytics.test.js
// Unit & Express route tests for DiDE Spatial Heatmap & Analytics Dashboard API

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const express = require('express');

const {
  createAnalyticsRouter,
  parseBbox,
  parseDateParam,
  escapeCsvCell,
  toCsvRow,
  buildEventFilterSql,
  TtlCache,
} = require('../routes/analytics');

test('parseBbox parses valid bounding boxes and rejects invalid inputs', () => {
  assert.deepEqual(parseBbox('32.7,39.8,32.9,40.0'), {
    minLng: 32.7,
    minLat: 39.8,
    maxLng: 32.9,
    maxLat: 40.0,
  });
  assert.equal(parseBbox('invalid'), null);
  assert.equal(parseBbox('33,39,32,40'), null); // minLng >= maxLng
  assert.equal(parseBbox('-200,0,10,10'), null); // out of range
  assert.equal(parseBbox(''), null);
});

test('parseDateParam parses valid dates and rejects garbage', () => {
  const d = parseDateParam('2026-12-01');
  assert.ok(d instanceof Date);
  assert.equal(d.toISOString().slice(0, 10), '2026-12-01');
  assert.equal(parseDateParam('not-a-date'), null);
  assert.equal(parseDateParam(''), null);
});

test('escapeCsvCell and toCsvRow handle quotes, commas, and newlines', () => {
  assert.equal(escapeCsvCell('simple'), 'simple');
  assert.equal(escapeCsvCell('a,b'), '"a,b"');
  assert.equal(escapeCsvCell('say "hi"'), '"say ""hi"""');
  assert.equal(toCsvRow([1, 'Trash, Park', null]), '1,"Trash, Park",');
});

test('buildEventFilterSql builds parameterized spatial + temporal SQL', () => {
  const { whereSql, params } = buildEventFilterSql({
    isAnon: true,
    showGoodOnLogin: true,
    showBadOnLogin: false,
    eventTypeId: 3,
    startDate: new Date('2026-01-01T00:00:00.000Z'),
    endDate: new Date('2026-12-31T00:00:00.000Z'),
    bbox: { minLng: 32.7, minLat: 39.8, maxLng: 32.8, maxLat: 39.9 },
  });

  assert.match(whereSql, /COALESCE\(l\."public_", false\) = true/);
  assert.match(whereSql, /o\.event_type = \$1/);
  assert.match(whereSql, /ST_MakeEnvelope\(\$4, \$5, \$6, \$7, 4326\)/);
  assert.equal(params.length, 7);
  assert.equal(params[0], 3);
  assert.equal(params[3], 32.7);
});

test('TtlCache stores, returns, and expires entries', async () => {
  const cache = new TtlCache(40, 10);
  cache.set('k1', { ok: true });
  assert.deepEqual(cache.get('k1'), { ok: true });
  await new Promise((r) => setTimeout(r, 60));
  assert.equal(cache.get('k1'), null);
});

test('Analytics Express routes respond cleanly with mocked PostgreSQL pool', async () => {
  const mockPool = {
    async query(sql) {
      if (sql.includes('SELECT 1')) return { rows: [{ '?column?': 1 }] };
      if (sql.includes('FROM public.event o') && sql.includes('ST_SnapToGrid')) {
        return { rows: [{ lat: 39.8655, lng: 32.7341, count: 12, agrees: 25 }] };
      }
      if (sql.includes('COUNT(*)::int AS total_events')) {
        return {
          rows: [
            {
              total_events: 15,
              last_7_days: 5,
              last_30_days: 12,
              total_agrees: 34,
              distinct_types: 3,
              active_contributors: 4,
              events_with_media: 9,
              centroid_lng: 32.7341,
              centroid_lat: 39.8655,
            },
          ],
        };
      }
      if (sql.includes('GROUP BY o.event_type')) {
        return {
          rows: [{ event_type_id: 1, name: 'Atik', name_en: 'Waste', is_public: true, count: 10, agrees: 20 }],
        };
      }
      if (sql.includes("DATE_TRUNC('day'")) {
        return { rows: [{ day: '2026-12-28', count: 6, agrees: 12 }] };
      }
      if (sql.includes('o.latitude') && sql.includes('o.longitude')) {
        return {
          rows: [
            {
              event_id: 1,
              event_type_name: 'Atik',
              event_type_name_en: 'Waste',
              latitude: 39.8655,
              longitude: 32.7341,
              num_agrees: 4,
              created_at: '2026-12-28T10:00:00.000Z',
              description: 'Test event',
            },
          ],
        };
      }
      return { rows: [] };
    },
  };

  const app = express();
  const tryAuth = (_req, _res, next) => next();
  app.use('/api', createAnalyticsRouter({ pool: mockPool, tryAuth, cacheTtlMs: 5000 }));

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  try {
    // 1. Health check
    const healthRes = await fetch(`${base}/api/health`);
    assert.equal(healthRes.status, 200);
    const health = await healthRes.json();
    assert.equal(health.status, 'ok');
    assert.equal(health.db, 'connected');

    // 2. Heatmap (first MISS, second HIT)
    const hm1 = await fetch(`${base}/api/analytics/heatmap?weight=agrees`);
    assert.equal(hm1.status, 200);
    assert.equal(hm1.headers.get('x-cache'), 'MISS');
    const hmData = await hm1.json();
    assert.equal(hmData.count, 1);
    assert.equal(hmData.points[0][0], 39.8655);

    const hm2 = await fetch(`${base}/api/analytics/heatmap?weight=agrees`);
    assert.equal(hm2.headers.get('x-cache'), 'HIT');

    // 3. Summary
    const sumRes = await fetch(`${base}/api/analytics/summary`);
    assert.equal(sumRes.status, 200);
    const sum = await sumRes.json();
    assert.equal(sum.kpis.total_events, 15);
    assert.equal(sum.kpis.media_coverage_pct, 60);
    assert.equal(sum.hotspots.length, 1);

    // 4. CSV Export
    const csvRes = await fetch(`${base}/api/analytics/export.csv`);
    assert.equal(csvRes.status, 200);
    assert.match(csvRes.headers.get('content-type'), /text\/csv/);
    const csvText = await csvRes.text();
    assert.match(csvText, /event_id,event_type_name/);
    assert.match(csvText, /39\.8655,32\.7341/);
  } finally {
    server.close();
  }
});
