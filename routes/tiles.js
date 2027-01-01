// routes/tiles.js
// Native PostGIS Mapbox Vector Tiles (MVT) server using ST_TileEnvelope + ST_AsMVTGeom + ST_AsMVT.
// Eliminates heavy full-dataset GeoJSON downloads by serving compact, gzipped, cached protobuf tiles.

const express = require('express');
const crypto = require('crypto');
const zlib = require('zlib');

const MAX_ZOOM = 22;
const TILE_CACHE_TTL_MS = Math.max(0, parseInt(process.env.MVT_CACHE_TTL_MS || '30000', 10) || 30000);
const TILE_CACHE_MAX_ENTRIES = Math.max(50, parseInt(process.env.MVT_CACHE_MAX || '500', 10) || 500);

function parseTileCoords(zRaw, xRaw, yRaw) {
  const z = Number(zRaw);
  const x = Number(xRaw);
  const y = Number(yRaw);
  if (!Number.isInteger(z) || !Number.isInteger(x) || !Number.isInteger(y)) {
    return { error: 'Tile coordinates z, x, y must be integers' };
  }
  if (z < 0 || z > MAX_ZOOM) {
    return { error: `Zoom z must be between 0 and ${MAX_ZOOM}` };
  }
  const maxIndex = (1 << z) - 1;
  if (x < 0 || y < 0 || x > maxIndex || y > maxIndex) {
    return { error: `Tile x, y must be within [0, ${maxIndex}] for zoom ${z}` };
  }
  return { z, x, y };
}

function getBaseUrl(req) {
  const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'http').split(',')[0].trim();
  const host = String(req.headers['x-forwarded-host'] || req.get('host') || 'localhost:3000').split(',')[0].trim();
  return `${proto}://${host}`;
}

function acceptsGzip(req) {
  return /\bgzip\b/i.test(String(req.headers['accept-encoding'] || ''));
}

function createTilesRouter({ pool, listGeomTables, assertSafeIdent, publicGoodBadWhere }) {
  const router = express.Router();
  const cache = new Map();
  const stats = {
    hits: 0,
    misses: 0,
    emptyTiles: 0,
    totalGenMs: 0,
    generatedCount: 0,
  };

  const getPublicWhere = () => (typeof publicGoodBadWhere === 'function' ? publicGoodBadWhere() : 'o."public_" = TRUE');

  function cacheGet(key) {
    if (TILE_CACHE_TTL_MS <= 0) return null;
    const entry = cache.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      cache.delete(key);
      return null;
    }
    // LRU touch
    cache.delete(key);
    cache.set(key, entry);
    return entry;
  }

  function cacheSet(key, buf) {
    if (TILE_CACHE_TTL_MS <= 0) return null;
    while (cache.size >= TILE_CACHE_MAX_ENTRIES) {
      const oldest = cache.keys().next().value;
      if (oldest === undefined) break;
      cache.delete(oldest);
    }
    const raw = Buffer.isBuffer(buf) ? buf : Buffer.alloc(0);
    const gz = raw.length > 64 ? zlib.gzipSync(raw, { level: 6 }) : null;
    const etag = raw.length
      ? `"mvt-${crypto.createHash('sha1').update(raw).digest('hex').slice(0, 16)}"`
      : '"mvt-empty"';
    const entry = {
      raw,
      gz,
      etag,
      expiresAt: Date.now() + TILE_CACHE_TTL_MS,
    };
    cache.set(key, entry);
    return entry;
  }

  function invalidateCache() {
    cache.clear();
  }

  function sendTile(req, res, entry, hitStatus) {
    res.setHeader('X-Tile-Cache', hitStatus);
    res.setHeader('Cache-Control', `public, max-age=${Math.floor(TILE_CACHE_TTL_MS / 1000)}`);
    res.setHeader('Vary', 'Accept-Encoding');

    if (!entry || !entry.raw || entry.raw.length === 0) {
      return res.status(204).end();
    }

    res.setHeader('ETag', entry.etag);
    if (req.headers['if-none-match'] === entry.etag) {
      return res.status(304).end();
    }

    res.setHeader('Content-Type', 'application/vnd.mapbox-vector-tile');
    if (entry.gz && acceptsGzip(req)) {
      res.setHeader('Content-Encoding', 'gzip');
      res.setHeader('Content-Length', String(entry.gz.length));
      return res.status(200).send(entry.gz);
    }
    res.setHeader('Content-Length', String(entry.raw.length));
    return res.status(200).send(entry.raw);
  }

  // Ensure PostGIS GIST & composite indexes exist for blazing-fast MVT & OGC queries
  async function ensureTileIndexes() {
    const queries = [
      `CREATE INDEX IF NOT EXISTS event_geom_gix ON public.event USING GIST (geom)`,
      `CREATE INDEX IF NOT EXISTS event_active_type_created_idx ON public.event (active, event_type, created_at DESC)`,
    ];
    for (const q of queries) {
      try {
        await pool.query(q);
      } catch (e) {
        console.warn('[MVT] index ensure warning:', e.message);
      }
    }
  }

  // TileJSON 3.0.0 descriptor for DiDE public events
  router.get('/api/tiles/events/tilejson.json', async (req, res) => {
    const baseUrl = getBaseUrl(req);
    let bounds = [-180, -85.0511, 180, 85.0511];
    let center = [32.735, 39.869, 13];
    try {
      const r = await pool.query(`
        SELECT ST_XMin(ext) AS minx, ST_YMin(ext) AS miny,
               ST_XMax(ext) AS maxx, ST_YMax(ext) AS maxy
        FROM (
          SELECT ST_Extent(e.geom) AS ext
          FROM public.event e
          JOIN public.event_type o ON o.event_type_id = e.event_type
          WHERE COALESCE(e.active, true) = true
            AND COALESCE(o.active, true) = true
            AND (${getPublicWhere()})
            AND e.geom IS NOT NULL
        ) s
      `);
      const row = r.rows[0];
      if (row && [row.minx, row.miny, row.maxx, row.maxy].every((v) => v != null && Number.isFinite(Number(v)))) {
        bounds = [Number(row.minx), Number(row.miny), Number(row.maxx), Number(row.maxy)];
        center = [(bounds[0] + bounds[2]) / 2, (bounds[1] + bounds[3]) / 2, 13];
      }
    } catch {}

    res.json({
      tilejson: '3.0.0',
      name: 'DiDE Public Environmental Events (MVT)',
      description: 'PostGIS ST_AsMVT vector tiles for active public environmental reports in DiDE.',
      scheme: 'xyz',
      tiles: [`${baseUrl}/api/tiles/events/{z}/{x}/{y}.mvt`],
      minzoom: 0,
      maxzoom: MAX_ZOOM,
      bounds,
      center,
      vector_layers: [
        {
          id: 'events',
          description: 'Public environmental event points',
          minzoom: 0,
          maxzoom: MAX_ZOOM,
          fields: {
            event_id: 'Number',
            event_type_id: 'Number',
            event_type: 'String',
            event_type_en: 'String',
            description: 'String',
            num_agrees: 'Number',
            created_at: 'String',
          },
        },
      ],
    });
  });

  // Telemetry for JMeter & UI benchmarking
  router.get('/api/tiles/cache/stats', (_req, res) => {
    const total = stats.hits + stats.misses;
    res.json({
      cacheEntries: cache.size,
      maxEntries: TILE_CACHE_MAX_ENTRIES,
      ttlMs: TILE_CACHE_TTL_MS,
      hits: stats.hits,
      misses: stats.misses,
      emptyTiles: stats.emptyTiles,
      hitRatio: total > 0 ? Number((stats.hits / total).toFixed(4)) : 0,
      avgGenerationMs: stats.generatedCount > 0 ? Number((stats.totalGenMs / stats.generatedCount).toFixed(2)) : 0,
    });
  });

  // Public events MVT endpoint
  router.get('/api/tiles/events/:z/:x/:y.mvt', async (req, res) => {
    const coords = parseTileCoords(req.params.z, req.params.x, req.params.y);
    if (coords.error) {
      return res.status(400).json({ error: 'invalid_tile', message: coords.error });
    }

    const eventTypeFilter = req.query.event_type != null && String(req.query.event_type).trim() !== ''
      ? parseInt(req.query.event_type, 10)
      : null;
    if (req.query.event_type != null && String(req.query.event_type).trim() !== '' && !Number.isInteger(eventTypeFilter)) {
      return res.status(400).json({ error: 'invalid_event_type', message: 'event_type must be an integer' });
    }

    const cacheKey = `events:${coords.z}/${coords.x}/${coords.y}:et=${eventTypeFilter ?? 'all'}`;
    const cached = cacheGet(cacheKey);
    if (cached) {
      stats.hits++;
      return sendTile(req, res, cached, 'HIT');
    }

    stats.misses++;
    const t0 = Date.now();
    try {
      const params = [coords.z, coords.x, coords.y];
      let typeClause = '';
      if (eventTypeFilter != null) {
        params.push(eventTypeFilter);
        typeClause = `AND e.event_type = $4`;
      }

      const sql = `
        WITH bounds AS (
          SELECT
            ST_TileEnvelope($1::int, $2::int, $3::int) AS geom_3857,
            ST_Transform(ST_TileEnvelope($1::int, $2::int, $3::int), 4326) AS geom_4326
        ),
        mvtgeom AS (
          SELECT
            e.event_id,
            e.event_type AS event_type_id,
            COALESCE(o.event_type_name, '') AS event_type,
            COALESCE(o.event_type_name_translations, '') AS event_type_en,
            COALESCE(left(e.description, 240), '') AS description,
            COALESCE(e.num_agrees, 0) AS num_agrees,
            to_char(e.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS created_at,
            ST_AsMVTGeom(
              ST_Transform(e.geom, 3857),
              bounds.geom_3857,
              4096,
              256,
              true
            ) AS geom
          FROM public.event e
          JOIN public.event_type o ON o.event_type_id = e.event_type
          CROSS JOIN bounds
          WHERE COALESCE(e.active, true) = true
            AND COALESCE(o.active, true) = true
            AND (${getPublicWhere()})
            AND e.geom IS NOT NULL
            AND e.geom && bounds.geom_4326
            ${typeClause}
        )
        SELECT ST_AsMVT(mvtgeom.*, 'events', 4096, 'geom', 'event_id') AS mvt
        FROM mvtgeom
        WHERE geom IS NOT NULL
      `;

      const r = await pool.query(sql, params);
      const buf = r.rows[0] && r.rows[0].mvt ? r.rows[0].mvt : Buffer.alloc(0);
      stats.totalGenMs += Date.now() - t0;
      stats.generatedCount++;
      if (!buf || buf.length === 0) stats.emptyTiles++;

      const entry = cacheSet(cacheKey, buf) || { raw: buf, gz: null, etag: '"mvt-nocache"' };
      return sendTile(req, res, entry, 'MISS');
    } catch (e) {
      console.error('[MVT] /api/tiles/events error:', e.message);
      return res.status(500).json({ error: 'tile_error', message: 'Failed to generate vector tile' });
    }
  });

  // Dynamic public PostGIS vector layer MVT endpoint
  router.get('/api/tiles/layer/:table/:z/:x/:y.mvt', async (req, res) => {
    const coords = parseTileCoords(req.params.z, req.params.x, req.params.y);
    if (coords.error) {
      return res.status(400).json({ error: 'invalid_tile', message: coords.error });
    }

    try {
      const safeTable = assertSafeIdent ? assertSafeIdent(req.params.table, 'table') : String(req.params.table);
      const tables = typeof listGeomTables === 'function' ? await listGeomTables() : [];
      const hit = tables.find((t) => t.table === safeTable);
      if (!hit) {
        return res.status(404).json({ error: 'layer_not_found', message: `Vector layer "${safeTable}" not found` });
      }
      const safeGeom = assertSafeIdent ? assertSafeIdent(hit.geomColumn || 'geom', 'column') : (hit.geomColumn || 'geom');

      const cacheKey = `layer:${safeTable}:${coords.z}/${coords.x}/${coords.y}`;
      const cached = cacheGet(cacheKey);
      if (cached) {
        stats.hits++;
        return sendTile(req, res, cached, 'HIT');
      }

      stats.misses++;
      const t0 = Date.now();
      const sql = `
        WITH bounds AS (
          SELECT
            ST_TileEnvelope($1::int, $2::int, $3::int) AS geom_3857,
            ST_Transform(ST_TileEnvelope($1::int, $2::int, $3::int), 4326) AS geom_4326
        ),
        mvtgeom AS (
          SELECT
            t.event_type,
            COALESCE(o.event_type_name, '') AS event_type_name,
            ST_AsMVTGeom(
              ST_Transform(t.${safeGeom}, 3857),
              bounds.geom_3857,
              4096,
              256,
              true
            ) AS geom
          FROM public.${safeTable} t
          JOIN public.event_type o ON o.event_type_id = t.event_type
          CROSS JOIN bounds
          WHERE t.${safeGeom} IS NOT NULL
            AND t.event_type IS NOT NULL
            AND o.active = TRUE
            AND (${getPublicWhere()})
            AND t.${safeGeom} && bounds.geom_4326
        )
        SELECT ST_AsMVT(mvtgeom.*, $4::text, 4096, 'geom') AS mvt
        FROM mvtgeom
        WHERE geom IS NOT NULL
      `;
      const r = await pool.query(sql, [coords.z, coords.x, coords.y, safeTable]);
      const buf = r.rows[0] && r.rows[0].mvt ? r.rows[0].mvt : Buffer.alloc(0);
      stats.totalGenMs += Date.now() - t0;
      stats.generatedCount++;
      if (!buf || buf.length === 0) stats.emptyTiles++;

      const entry = cacheSet(cacheKey, buf) || { raw: buf, gz: null, etag: '"mvt-nocache"' };
      return sendTile(req, res, entry, 'MISS');
    } catch (e) {
      console.error('[MVT] /api/tiles/layer error:', e.message);
      return res.status(500).json({ error: 'tile_error', message: 'Failed to generate layer vector tile' });
    }
  });

  return { router, invalidateCache, ensureTileIndexes };
}

module.exports = {
  createTilesRouter,
  parseTileCoords,
};
