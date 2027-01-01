// tests/ogc-mvt-pwa.test.js
// Automated unit & HTTP integration tests for DiDE's:
//   1) Native OGC API - Features (Part 1: Core) & OpenAPI 3.0 / Swagger
//   2) PostGIS Mapbox Vector Tiles (ST_AsMVT) & LRU Tile Cache
//   3) Offline-First PWA Idempotent Batch Sync & Manifest/SW Assets

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const express = require('express');

const { createOgcRouter, parseBbox, parseDatetime, parsePagination, CONFORMANCE_CLASSES } = require('../routes/ogc');
const { createTilesRouter, parseTileCoords } = require('../routes/tiles');
const { createOfflineSyncRouter, validateOfflineObservation } = require('../routes/offlineSync');
const { createGeofenceRouter, validateGeofenceInput, buildGeoRssAtom } = require('../routes/geofence');

function createMockPool() {
  const insertedUuids = new Map();
  let nextEventId = 100;

  return {
    async query(sql, params = []) {
      const q = String(sql);

      // Extent query
      if (q.includes('ST_Extent')) {
        return {
          rows: [
            {
              minx: 32.72,
              miny: 39.86,
              maxx: 32.75,
              maxy: 39.88,
              min_t: '2026-06-01T00:00:00.000Z',
              max_t: '2026-12-31T00:00:00.000Z',
            },
          ],
          rowCount: 1,
        };
      }

      // OGC items COUNT
      if (q.includes('SELECT COUNT(*)::int AS total')) {
        return { rows: [{ total: 2 }], rowCount: 1 };
      }

      // OGC single item lookup
      if (q.includes('WHERE e.event_id = $1')) {
        const fid = params[0];
        if (fid === 42) {
          return {
            rowCount: 1,
            rows: [
              {
                event_id: 42,
                latitude: 39.87009,
                longitude: 32.73185,
                event_type_id: 1,
                event_type: 'Waste',
                event_type_en: 'Waste',
                description: 'Beytepe reference observation',
                created_at: '2026-11-15T10:00:00.000Z',
                photo_urls: '["/uploads/sample.jpg"]',
                num_agrees: 3,
                direction: 125.5,
                geometry: { type: 'Point', coordinates: [32.73185, 39.87009] },
              },
            ],
          };
        }
        return { rowCount: 0, rows: [] };
      }

      // OGC items SELECT
      if (q.includes('ST_AsGeoJSON(e.geom)::jsonb AS geometry')) {
        return {
          rowCount: 2,
          rows: [
            {
              event_id: 42,
              latitude: 39.87009,
              longitude: 32.73185,
              event_type_id: 1,
              event_type: 'Waste',
              event_type_en: 'Waste',
              description: 'Beytepe Campus test point',
              created_at: '2026-11-15T10:00:00.000Z',
              photo_urls: '[]',
              num_agrees: 3,
              direction: null,
              geometry: { type: 'Point', coordinates: [32.73185, 39.87009] },
            },
            {
              event_id: 41,
              latitude: 39.868,
              longitude: 32.734,
              event_type_id: 2,
              event_type: 'Noise',
              event_type_en: 'Noise',
              description: 'Road noise report',
              created_at: '2026-11-14T08:30:00.000Z',
              photo_urls: '[]',
              num_agrees: 1,
              direction: null,
              geometry: { type: 'Point', coordinates: [32.734, 39.868] },
            },
          ],
        };
      }

      // PostGIS MVT tile query
      if (q.includes('ST_AsMVT(')) {
        const [z, x, y] = params;
        if (z === 12 && x === 2420 && y === 1551) {
          // Simulated non-empty protobuf buffer (>64 bytes so gzip branch is also exercised)
          return { rows: [{ mvt: Buffer.from('MVT_MOCK_TILE_PAYLOAD_'.repeat(6)) }], rowCount: 1 };
        }
        return { rows: [{ mvt: Buffer.alloc(0) }], rowCount: 1 };
      }

      // Offline sync idempotency lookup
      if (q.includes('SELECT event_id FROM public.event WHERE client_uuid = $1')) {
        const existingId = insertedUuids.get(params[0]);
        return existingId ? { rowCount: 1, rows: [{ event_id: existingId }] } : { rowCount: 0, rows: [] };
      }

      // Event type validation
      if (q.includes('FROM public.event_type WHERE event_type_id = $1')) {
        return params[0] === 1 ? { rowCount: 1, rows: [{ event_type_id: 1 }] } : { rowCount: 0, rows: [] };
      }

      // Offline sync insert
      if (q.includes('INSERT INTO public.event')) {
        const clientUuid = params[10];
        const newId = ++nextEventId;
        insertedUuids.set(clientUuid, newId);
        return { rowCount: 1, rows: [{ event_id: newId }] };
      }

      return { rowCount: 0, rows: [] };
    },
  };
}

function httpRequest(baseUrl, reqPath, options = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(reqPath, baseUrl);
    const req = http.request(
      url,
      {
        method: options.method || 'GET',
        headers: options.headers || {},
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const buf = Buffer.concat(chunks);
          let json = null;
          try { json = JSON.parse(buf.toString('utf8')); } catch {}
          resolve({ status: res.statusCode, headers: res.headers, body: buf, text: buf.toString('utf8'), json });
        });
      }
    );
    req.on('error', reject);
    if (options.body) req.write(options.body);
    req.end();
  });
}

describe('OGC API – Features Parameter Validators', () => {
  it('parses valid 4D and 6D bboxes and rejects invalid ones', () => {
    assert.deepEqual(parseBbox('32.70,39.85,32.76,39.90'), { minx: 32.7, miny: 39.85, maxx: 32.76, maxy: 39.9 });
    assert.deepEqual(parseBbox('32.7,39.8,0,32.8,39.9,100'), { minx: 32.7, miny: 39.8, maxx: 32.8, maxy: 39.9 });
    assert.ok(parseBbox('33,39,32,40').error);
    assert.ok(parseBbox('-200,0,10,10').error);
    assert.ok(parseBbox('abc,1,2,3').error);
  });

  it('parses RFC 3339 datetime instants and intervals', () => {
    const instant = parseDatetime('2026-11-15T10:00:00Z');
    assert.equal(instant.start, '2026-11-15T10:00:00.000Z');
    assert.equal(instant.end, '2026-11-15T10:00:00.000Z');

    const openEnd = parseDatetime('2026-01-01T00:00:00Z/..');
    assert.equal(openEnd.start, '2026-01-01T00:00:00.000Z');
    assert.equal(openEnd.end, null);

    assert.ok(parseDatetime('2026-12-01T00:00:00Z/2026-01-01T00:00:00Z').error);
    assert.ok(parseDatetime('not-a-date').error);
  });

  it('validates pagination bounds', () => {
    assert.deepEqual(parsePagination({}), { limit: 100, offset: 0 });
    assert.deepEqual(parsePagination({ limit: '50', offset: '10' }), { limit: 50, offset: 10 });
    assert.ok(parsePagination({ limit: '5000' }).error);
    assert.ok(parsePagination({ offset: '-1' }).error);
  });
});

describe('PostGIS MVT Tile Coordinate Validator', () => {
  it('accepts valid z/x/y coordinates and rejects out-of-range ones', () => {
    assert.deepEqual(parseTileCoords('0', '0', '0'), { z: 0, x: 0, y: 0 });
    assert.deepEqual(parseTileCoords('12', '2420', '1551'), { z: 12, x: 2420, y: 1551 });
    assert.ok(parseTileCoords('0', '1', '0').error);
    assert.ok(parseTileCoords('25', '0', '0').error);
    assert.ok(parseTileCoords('12', '-1', '5').error);
  });
});

describe('Offline-First PWA Observation Validator', () => {
  it('validates UUID and coordinates properly', () => {
    const valid = validateOfflineObservation({
      client_uuid: '550e8400-e29b-41d4-a716-446655440000',
      latitude: 39.87009,
      longitude: 32.73185,
      event_type: 1,
      description: 'Offline campus report',
    });
    assert.equal(valid.ok, true);
    assert.ok(validateOfflineObservation({ client_uuid: 'bad-id', latitude: 39.87, longitude: 32.73 }).error);
    assert.ok(validateOfflineObservation({ client_uuid: '550e8400-e29b-41d4-a716-446655440000', latitude: 999, longitude: 32 }).error);
  });
});

describe('HTTP Integration: OGC API, PostGIS MVT & Offline Sync', () => {
  let server;
  let baseUrl;
  let mockPool;

  before(async () => {
    mockPool = createMockPool();
    const app = express();
    app.use(express.json());

    const mockRequireAuth = (req, res, next) => {
      if (req.headers['x-test-user'] === 'expert') {
        req.user = { id: 7, username: 'field_expert', role: 'user', solver: false };
        return next();
      }
      if (req.headers['x-test-user'] === 'solver') {
        req.user = { id: 8, username: 'field_solver', role: 'user', solver: true };
        return next();
      }
      return res.status(401).json({ error: 'unauthenticated' });
    };

    const ogc = createOgcRouter({
      pool: mockPool,
      listGeomTables: async () => [{ table: 'buildings', geomColumn: 'geom' }],
      assertSafeIdent: (n) => n,
      publicGoodBadWhere: () => 'o."public_" = TRUE',
    });
    const tiles = createTilesRouter({
      pool: mockPool,
      listGeomTables: async () => [{ table: 'buildings', geomColumn: 'geom' }],
      assertSafeIdent: (n) => n,
      publicGoodBadWhere: () => 'o."public_" = TRUE',
    });
    const offline = createOfflineSyncRouter({
      pool: mockPool,
      requireAuth: mockRequireAuth,
      restrictGNSS: false,
      onDataChanged: () => {
        ogc.invalidateCache();
        tiles.invalidateCache();
      },
    });

    app.use(ogc.router);
    app.use(tiles.router);
    app.use(offline.router);

    await new Promise((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  after(async () => {
    if (server) await new Promise((r) => server.close(r));
  });

  it('serves OGC landing page, conformance, OpenAPI spec, and Swagger UI', async () => {
    const landing = await httpRequest(baseUrl, '/api/ogc');
    assert.equal(landing.status, 200);
    assert.ok(landing.json.links.some((l) => l.rel === 'data'));
    assert.ok(landing.json.links.some((l) => l.rel === 'conformance'));

    const conf = await httpRequest(baseUrl, '/api/ogc/conformance');
    assert.equal(conf.status, 200);
    assert.deepEqual(conf.json.conformsTo, CONFORMANCE_CLASSES);

    const spec = await httpRequest(baseUrl, '/api/ogc/api');
    assert.equal(spec.status, 200);
    assert.equal(spec.json.openapi, '3.0.3');
    assert.ok(spec.json.paths['/api/tiles/events/{z}/{x}/{y}.mvt']);

    const docs = await httpRequest(baseUrl, '/api/docs');
    assert.equal(docs.status, 200);
    assert.ok(docs.text.includes('SwaggerUIBundle'));
  });

  it('serves OGC collections and GeoJSON FeatureCollection with [lon, lat] & ETag 304', async () => {
    const cols = await httpRequest(baseUrl, '/api/ogc/collections');
    assert.equal(cols.status, 200);
    assert.ok(cols.json.collections.some((c) => c.id === 'events'));
    assert.ok(cols.json.collections.some((c) => c.id === 'buildings'));

    const items = await httpRequest(baseUrl, '/api/ogc/collections/events/items?bbox=32.70,39.85,32.76,39.90&limit=10');
    assert.equal(items.status, 200);
    assert.ok(items.headers['content-type'].includes('application/geo+json'));
    assert.equal(items.json.type, 'FeatureCollection');
    assert.equal(items.json.numberMatched, 2);
    assert.equal(items.json.numberReturned, 2);
    assert.deepEqual(items.json.features[0].geometry.coordinates, [32.73185, 39.87009]);

    const etag = items.headers.etag;
    assert.ok(etag);
    const cached304 = await httpRequest(baseUrl, '/api/ogc/collections/events/items?bbox=32.70,39.85,32.76,39.90&limit=10', {
      headers: { 'If-None-Match': etag },
    });
    assert.equal(cached304.status, 304);

    const badBbox = await httpRequest(baseUrl, '/api/ogc/collections/events/items?bbox=bad');
    assert.equal(badBbox.status, 400);

    const single = await httpRequest(baseUrl, '/api/ogc/collections/events/items/42');
    assert.equal(single.status, 200);
    assert.equal(single.json.id, 42);
  });

  it('serves PostGIS MVT tiles with cache HIT/MISS, ETag 304, empty 204, and TileJSON', async () => {
    const tj = await httpRequest(baseUrl, '/api/tiles/events/tilejson.json');
    assert.equal(tj.status, 200);
    assert.equal(tj.json.tilejson, '3.0.0');

    const miss = await httpRequest(baseUrl, '/api/tiles/events/12/2420/1551.mvt');
    assert.equal(miss.status, 200);
    assert.equal(miss.headers['content-type'], 'application/vnd.mapbox-vector-tile');
    assert.equal(miss.headers['x-tile-cache'], 'MISS');

    const hit = await httpRequest(baseUrl, '/api/tiles/events/12/2420/1551.mvt');
    assert.equal(hit.status, 200);
    assert.equal(hit.headers['x-tile-cache'], 'HIT');

    const notMod = await httpRequest(baseUrl, '/api/tiles/events/12/2420/1551.mvt', {
      headers: { 'If-None-Match': hit.headers.etag },
    });
    assert.equal(notMod.status, 304);

    const empty = await httpRequest(baseUrl, '/api/tiles/events/12/100/100.mvt');
    assert.equal(empty.status, 204);

    const badTile = await httpRequest(baseUrl, '/api/tiles/events/99/0/0.mvt');
    assert.equal(badTile.status, 400);

    const stats = await httpRequest(baseUrl, '/api/tiles/cache/stats');
    assert.equal(stats.status, 200);
    assert.ok(stats.json.hits >= 1);
    assert.ok(stats.json.misses >= 1);
  });

  it('synchronizes offline PWA batches idempotently and enforces authentication/roles', async () => {
    const unauth = await httpRequest(baseUrl, '/api/offline/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ observations: [] }),
    });
    assert.equal(unauth.status, 401);

    const solver = await httpRequest(baseUrl, '/api/offline/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-test-user': 'solver' },
      body: JSON.stringify({ observations: [] }),
    });
    assert.equal(solver.status, 403);

    const uuid = '550e8400-e29b-41d4-a716-446655440000';
    const first = await httpRequest(baseUrl, '/api/offline/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-test-user': 'expert' },
      body: JSON.stringify({
        observations: [
          { client_uuid: uuid, latitude: 39.87009, longitude: 32.73185, event_type: 1, description: 'Field observation 1' },
          { client_uuid: 'invalid-uuid', latitude: 39.87, longitude: 32.73 },
        ],
      }),
    });
    assert.equal(first.status, 200);
    assert.equal(first.json.synced, 1);
    assert.equal(first.json.results[0].status, 'synced');
    assert.equal(first.json.results[1].status, 'rejected');

    // Retry the exact same UUID -> must be marked duplicate, NOT inserted twice
    const retry = await httpRequest(baseUrl, '/api/offline/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-test-user': 'expert' },
      body: JSON.stringify({
        observations: [{ client_uuid: uuid, latitude: 39.87009, longitude: 32.73185, event_type: 1 }],
      }),
    });
    assert.equal(retry.status, 200);
    assert.equal(retry.json.synced, 0);
    assert.equal(retry.json.results[0].status, 'duplicate');
    assert.equal(retry.json.results[0].event_id, first.json.results[0].event_id);
  });
});

describe('PWA Static Assets Integrity', () => {
  it('has valid manifest.json and required Service Worker / client scripts', () => {
    const manifestPath = path.join(__dirname, '..', 'public', 'manifest.json');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    assert.equal(manifest.display, 'standalone');
    assert.equal(manifest.start_url, '/');
    assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 1);

    for (const rel of ['public/sw.js', 'public/js/offline-pwa.js', 'public/js/ogc-mvt-panel.js', 'public/js/geofence-panel.js']) {
      const p = path.join(__dirname, '..', rel);
      assert.ok(fs.existsSync(p), `Missing ${rel}`);
      assert.ok(fs.readFileSync(p, 'utf8').length > 200, `${rel} unexpectedly small`);
    }
  });
});

describe('Geofence Watch Zones & GeoRSS Feed', () => {
  it('validates geofence parameters and builds valid GeoRSS Atom XML', () => {
    const ok = validateGeofenceInput({ name: 'Beytepe Center', latitude: 39.8701, longitude: 32.7335, radius_m: 350 });
    assert.equal(ok.ok, true);
    assert.equal(ok.radius_m, 350);
    assert.ok(validateGeofenceInput({ name: 'A', latitude: 39.87, longitude: 32.73, radius_m: 300 }).error);
    assert.ok(validateGeofenceInput({ name: 'Too small', latitude: 39.87, longitude: 32.73, radius_m: 10 }).error);

    const xml = buildGeoRssAtom(
      'https://dide.example',
      { zone_id: 1, name: 'Beytepe Zone', latitude: 39.8701, longitude: 32.7335, radius_m: 350 },
      [{ event_id: 9, event_type: 'Waste', description: 'Overflowing bin', latitude: 39.87009, longitude: 32.73185, distance_m: 42.5, created_at: '2027-01-01T12:00:00Z' }]
    );
    assert.ok(xml.includes('xmlns:georss="http://www.georss.org/georss"'));
    assert.ok(xml.includes('<georss:point>39.87009 32.73185</georss:point>'));
  });

  it('serves geofence CRUD and ST_DWithin check endpoints', async () => {
    const mockPool = {
      async query(sql) {
        const q = String(sql);
        if (q.includes('INSERT INTO public.geofence_zones')) {
          return { rowCount: 1, rows: [{ zone_id: 5, name: 'Library Zone', latitude: 39.87, longitude: 32.73, radius_m: 300, created_at: '2027-01-01T00:00:00Z' }] };
        }
        if (q.includes('SELECT COUNT(*)::int AS total')) return { rowCount: 1, rows: [{ total: 4 }] };
        if (q.includes('FROM public.geofence_zones z')) {
          return { rowCount: 1, rows: [{ zone_id: 5, name: 'Library Zone', latitude: 39.87, longitude: 32.73, radius_m: 300, event_count: 4, distance_m: 25.0 }] };
        }
        return { rowCount: 0, rows: [] };
      },
    };
    const app = express();
    app.use(express.json());
    app.use(createGeofenceRouter({ pool: mockPool }).router);
    const srv = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
    const url = `http://127.0.0.1:${srv.address().port}`;
    try {
      const created = await httpRequest(url, '/api/geofences', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Library Zone', latitude: 39.87, longitude: 32.73, radius_m: 300 }),
      });
      assert.equal(created.status, 201);
      assert.equal(created.json.zone.event_count, 4);

      const check = await httpRequest(url, '/api/geofences/check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ latitude: 39.87, longitude: 32.73 }),
      });
      assert.equal(check.status, 200);
      assert.equal(check.json.triggered, true);
    } finally {
      await new Promise((r) => srv.close(r));
    }
  });
});
