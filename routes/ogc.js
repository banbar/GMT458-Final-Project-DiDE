// routes/ogc.js
// Native OGC API - Features (Part 1: Core, OGC 17-069r4) implementation for DiDE.
// Enables direct interoperability with QGIS, ArcGIS, OWSLib, and web clients
// without requiring a separate GeoServer installation.

const express = require('express');
const crypto = require('crypto');
const { buildOpenApiSpec, buildSwaggerHtml } = require('../services/openapiSpec');

const CONFORMANCE_CLASSES = [
  'http://www.opengis.net/spec/ogcapi-features-1/1.0/conf/core',
  'http://www.opengis.net/spec/ogcapi-features-1/1.0/conf/oas30',
  'http://www.opengis.net/spec/ogcapi-features-1/1.0/conf/geojson',
];

const DEFAULT_LIMIT = 100;
const MAX_LIMIT = 1000;
const OGC_CACHE_TTL_MS = Math.max(0, parseInt(process.env.OGC_CACHE_TTL_MS || '15000', 10) || 15000);
const OGC_CACHE_MAX = 256;

function parseBbox(raw) {
  if (raw == null || String(raw).trim() === '') return null;
  const parts = String(raw).split(',').map((s) => Number(s.trim()));
  if (parts.length !== 4 && parts.length !== 6) {
    return { error: 'bbox must have 4 comma-separated numbers: minLon,minLat,maxLon,maxLat' };
  }
  if (parts.some((n) => !Number.isFinite(n))) {
    return { error: 'bbox contains non-numeric values' };
  }
  const [minx, miny, maxx, maxy] = parts.length === 6 ? [parts[0], parts[1], parts[3], parts[4]] : parts;
  if (minx < -180 || maxx > 180 || miny < -90 || maxy > 90 || minx > maxx || miny > maxy) {
    return { error: 'bbox coordinates out of WGS84 range or inverted (min > max)' };
  }
  return { minx, miny, maxx, maxy };
}

function parseDatetime(raw) {
  if (raw == null || String(raw).trim() === '') return null;
  const s = String(raw).trim();
  const isOpen = (v) => v === '' || v === '..';

  if (s.includes('/')) {
    const parts = s.split('/');
    if (parts.length !== 2) return { error: 'datetime interval must contain a single "/"' };
    const [startRaw, endRaw] = parts.map((p) => p.trim());
    let start = null;
    let end = null;
    if (!isOpen(startRaw)) {
      const d = new Date(startRaw);
      if (Number.isNaN(d.getTime())) return { error: `Invalid datetime start: ${startRaw}` };
      start = d.toISOString();
    }
    if (!isOpen(endRaw)) {
      const d = new Date(endRaw);
      if (Number.isNaN(d.getTime())) return { error: `Invalid datetime end: ${endRaw}` };
      end = d.toISOString();
    }
    if (start && end && new Date(start) > new Date(end)) {
      return { error: 'datetime start must be earlier than or equal to end' };
    }
    return { start, end };
  }

  const instant = new Date(s);
  if (Number.isNaN(instant.getTime())) {
    return { error: `Invalid datetime value: ${s}` };
  }
  return { start: instant.toISOString(), end: instant.toISOString() };
}

function parsePagination(query) {
  let limit = DEFAULT_LIMIT;
  let offset = 0;

  if (query.limit != null && String(query.limit).trim() !== '') {
    const n = Number(query.limit);
    if (!Number.isInteger(n) || n < 1 || n > MAX_LIMIT) {
      return { error: `limit must be an integer between 1 and ${MAX_LIMIT}` };
    }
    limit = n;
  }

  if (query.offset != null && String(query.offset).trim() !== '') {
    const n = Number(query.offset);
    if (!Number.isInteger(n) || n < 0) {
      return { error: 'offset must be a non-negative integer' };
    }
    offset = n;
  }

  return { limit, offset };
}

function getBaseUrl(req) {
  const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'http')
    .split(',')[0]
    .trim();
  const host = String(req.headers['x-forwarded-host'] || req.get('host') || 'localhost:3000')
    .split(',')[0]
    .trim();
  return `${proto}://${host}`;
}

function safeParseJsonArray(val) {
  if (Array.isArray(val)) return val;
  if (typeof val !== 'string' || !val.trim()) return [];
  try {
    const parsed = JSON.parse(val);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function makeEtag(payloadStr) {
  return `"ogc-${crypto.createHash('sha1').update(payloadStr).digest('hex').slice(0, 16)}"`;
}

function createOgcRouter({ pool, listGeomTables, assertSafeIdent, publicGoodBadWhere }) {
  const router = express.Router();
  const cache = new Map();

  function getCached(key) {
    if (OGC_CACHE_TTL_MS <= 0) return null;
    const hit = cache.get(key);
    if (!hit) return null;
    if (Date.now() > hit.expiresAt) {
      cache.delete(key);
      return null;
    }
    return hit;
  }

  function setCached(key, body) {
    if (OGC_CACHE_TTL_MS <= 0) return null;
    if (cache.size >= OGC_CACHE_MAX) {
      const oldest = cache.keys().next().value;
      if (oldest !== undefined) cache.delete(oldest);
    }
    const serialized = JSON.stringify(body);
    const entry = {
      body,
      etag: makeEtag(serialized),
      expiresAt: Date.now() + OGC_CACHE_TTL_MS,
    };
    cache.set(key, entry);
    return entry;
  }

  function invalidateCache() {
    cache.clear();
  }

  function sendWithEtag(req, res, payload, contentType, cacheKey) {
    const entry = cacheKey ? setCached(cacheKey, payload) : null;
    const etag = entry ? entry.etag : makeEtag(JSON.stringify(payload));
    res.setHeader('Content-Type', contentType);
    res.setHeader('ETag', etag);
    res.setHeader('Cache-Control', `public, max-age=${Math.floor(OGC_CACHE_TTL_MS / 1000)}`);
    if (req.headers['if-none-match'] === etag) {
      return res.status(304).end();
    }
    return res.status(200).json(payload);
  }

  const getPublicWhere = () => (typeof publicGoodBadWhere === 'function' ? publicGoodBadWhere() : 'o."public_" = TRUE');

  async function listPublicVectorCollections() {
    if (typeof listGeomTables !== 'function') return [];
    try {
      const tables = await listGeomTables();
      return (tables || []).filter((t) => t && t.table && t.table !== 'event' && t.table !== 'dide_boundary');
    } catch {
      return [];
    }
  }

  async function getEventsExtent() {
    try {
      const r = await pool.query(`
        SELECT
          ST_XMin(ST_Extent(e.geom)) AS minx,
          ST_YMin(ST_Extent(e.geom)) AS miny,
          ST_XMax(ST_Extent(e.geom)) AS maxx,
          ST_YMax(ST_Extent(e.geom)) AS maxy,
          MIN(e.created_at) AS min_t,
          MAX(e.created_at) AS max_t
        FROM public.event e
        JOIN public.event_type o ON o.event_type_id = e.event_type
        WHERE COALESCE(e.active, true) = true
          AND COALESCE(o.active, true) = true
          AND (${getPublicWhere()})
          AND e.geom IS NOT NULL
      `);
      const row = r.rows[0];
      const bbox =
        row && [row.minx, row.miny, row.maxx, row.maxy].every((v) => v != null && Number.isFinite(Number(v)))
          ? [Number(row.minx), Number(row.miny), Number(row.maxx), Number(row.maxy)]
          : [-180, -90, 180, 90];
      const interval = [
        row && row.min_t ? new Date(row.min_t).toISOString() : null,
        row && row.max_t ? new Date(row.max_t).toISOString() : null,
      ];
      return { bbox, interval };
    } catch {
      return { bbox: [-180, -90, 180, 90], interval: [null, null] };
    }
  }

  function buildEventsCollectionMeta(baseUrl, extent) {
    return {
      id: 'events',
      title: 'DiDE Public Environmental Events',
      description: 'Public active participatory GIS environmental observations collected in DiDE (PII-redacted).',
      itemType: 'feature',
      crs: ['http://www.opengis.net/def/crs/OGC/1.3/CRS84'],
      extent: {
        spatial: { bbox: [extent.bbox], crs: 'http://www.opengis.net/def/crs/OGC/1.3/CRS84' },
        temporal: { interval: [extent.interval], trs: 'http://www.opengis.net/def/uom/ISO-8601/0/Gregorian' },
      },
      links: [
        { href: `${baseUrl}/api/ogc/collections/events`, rel: 'self', type: 'application/json', title: 'Events collection metadata' },
        { href: `${baseUrl}/api/ogc/collections/events/items`, rel: 'items', type: 'application/geo+json', title: 'Events GeoJSON features' },
        { href: `${baseUrl}/api/tiles/events/tilejson.json`, rel: 'tiles', type: 'application/json', title: 'Events PostGIS MVT TileJSON' },
      ],
    };
  }

  function buildLayerCollectionMeta(baseUrl, tbl) {
    return {
      id: tbl.table,
      title: `DiDE Spatial Layer: ${tbl.table}`,
      description: `Public PostGIS vector layer (${tbl.geomColumn || 'geom'}) exposed via OGC API – Features.`,
      itemType: 'feature',
      crs: ['http://www.opengis.net/def/crs/OGC/1.3/CRS84'],
      extent: {
        spatial: { bbox: [[-180, -90, 180, 90]], crs: 'http://www.opengis.net/def/crs/OGC/1.3/CRS84' },
      },
      links: [
        { href: `${baseUrl}/api/ogc/collections/${encodeURIComponent(tbl.table)}`, rel: 'self', type: 'application/json', title: `${tbl.table} metadata` },
        { href: `${baseUrl}/api/ogc/collections/${encodeURIComponent(tbl.table)}/items`, rel: 'items', type: 'application/geo+json', title: `${tbl.table} GeoJSON features` },
        { href: `${baseUrl}/api/tiles/layer/${encodeURIComponent(tbl.table)}/{z}/{x}/{y}.mvt`, rel: 'tiles', type: 'application/vnd.mapbox-vector-tile', title: `${tbl.table} MVT tiles` },
      ],
    };
  }

  // 1) Landing Page
  router.get('/api/ogc', (req, res) => {
    const baseUrl = getBaseUrl(req);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.json({
      title: 'DiDE — OGC API Features Service',
      description: 'Standards-compliant OGC API – Features (Part 1: Core) & PostGIS Vector Tiles endpoint for Digital Detectives of Environment (DiDE).',
      links: [
        { href: `${baseUrl}/api/ogc`, rel: 'self', type: 'application/json', title: 'This landing page' },
        { href: `${baseUrl}/api/ogc/api`, rel: 'service-desc', type: 'application/vnd.oai.openapi+json;version=3.0', title: 'OpenAPI 3.0 definition' },
        { href: `${baseUrl}/api/docs`, rel: 'service-doc', type: 'text/html', title: 'Interactive Swagger UI documentation' },
        { href: `${baseUrl}/api/ogc/conformance`, rel: 'conformance', type: 'application/json', title: 'OGC API conformance classes' },
        { href: `${baseUrl}/api/ogc/collections`, rel: 'data', type: 'application/json', title: 'Feature collections' },
        { href: `${baseUrl}/api/tiles/events/tilejson.json`, rel: 'tiles', type: 'application/json', title: 'Events Vector Tiles (TileJSON)' },
      ],
    });
  });

  // 2) Conformance
  router.get('/api/ogc/conformance', (_req, res) => {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.json({ conformsTo: CONFORMANCE_CLASSES });
  });

  // 3) OpenAPI 3.0 JSON & Interactive Swagger UI
  router.get('/api/ogc/api', (req, res) => {
    const baseUrl = getBaseUrl(req);
    res.setHeader('Content-Type', 'application/vnd.oai.openapi+json;version=3.0');
    res.json(buildOpenApiSpec(baseUrl));
  });

  router.get('/api/docs', (_req, res) => {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(buildSwaggerHtml('/api/ogc/api'));
  });

  // 4) Collections
  router.get('/api/ogc/collections', async (req, res) => {
    try {
      const baseUrl = getBaseUrl(req);
      const cacheKey = `collections:${baseUrl}`;
      const hit = getCached(cacheKey);
      if (hit) {
        res.setHeader('X-OGC-Cache', 'HIT');
        if (req.headers['if-none-match'] === hit.etag) return res.status(304).end();
        res.setHeader('ETag', hit.etag);
        return res.json(hit.body);
      }

      const [extent, vectorTables] = await Promise.all([getEventsExtent(), listPublicVectorCollections()]);
      const collections = [
        buildEventsCollectionMeta(baseUrl, extent),
        ...vectorTables.map((t) => buildLayerCollectionMeta(baseUrl, t)),
      ];

      const payload = {
        links: [
          { href: `${baseUrl}/api/ogc/collections`, rel: 'self', type: 'application/json', title: 'Collections' },
        ],
        collections,
      };
      res.setHeader('X-OGC-Cache', 'MISS');
      return sendWithEtag(req, res, payload, 'application/json; charset=utf-8', cacheKey);
    } catch (e) {
      console.error('[OGC] /collections error:', e.message);
      return res.status(500).json({ code: 'InternalServerError', description: 'Failed to list collections' });
    }
  });

  // 5) Single Collection
  router.get('/api/ogc/collections/:collectionId', async (req, res) => {
    try {
      const baseUrl = getBaseUrl(req);
      const cid = String(req.params.collectionId || '');
      if (cid === 'events') {
        const extent = await getEventsExtent();
        return res.json(buildEventsCollectionMeta(baseUrl, extent));
      }
      const tables = await listPublicVectorCollections();
      const found = tables.find((t) => t.table === cid);
      if (!found) {
        return res.status(404).json({ code: 'NotFound', description: `Collection "${cid}" not found` });
      }
      return res.json(buildLayerCollectionMeta(baseUrl, found));
    } catch (e) {
      console.error('[OGC] /collections/:id error:', e.message);
      return res.status(500).json({ code: 'InternalServerError', description: 'Failed to load collection metadata' });
    }
  });

  // 6) Collection Items (GeoJSON FeatureCollection with bbox, datetime, limit, offset)
  router.get('/api/ogc/collections/:collectionId/items', async (req, res) => {
    try {
      const baseUrl = getBaseUrl(req);
      const cid = String(req.params.collectionId || '');
      const bbox = parseBbox(req.query.bbox);
      if (bbox && bbox.error) return res.status(400).json({ code: 'InvalidParameterValue', description: bbox.error });

      const dt = parseDatetime(req.query.datetime);
      if (dt && dt.error) return res.status(400).json({ code: 'InvalidParameterValue', description: dt.error });

      const page = parsePagination(req.query);
      if (page.error) return res.status(400).json({ code: 'InvalidParameterValue', description: page.error });

      const cacheKey = `items:${cid}:${req.originalUrl}`;
      const hit = getCached(cacheKey);
      if (hit) {
        res.setHeader('X-OGC-Cache', 'HIT');
        if (req.headers['if-none-match'] === hit.etag) return res.status(304).end();
        res.setHeader('ETag', hit.etag);
        res.setHeader('Content-Type', 'application/geo+json; charset=utf-8');
        return res.status(200).json(hit.body);
      }

      if (cid === 'events') {
        const where = [
          'COALESCE(e.active, true) = true',
          'COALESCE(o.active, true) = true',
          `(${getPublicWhere()})`,
          'e.geom IS NOT NULL',
        ];
        const params = [];

        if (bbox) {
          params.push(bbox.minx, bbox.miny, bbox.maxx, bbox.maxy);
          const i = params.length;
          where.push(`e.geom && ST_MakeEnvelope($${i - 3}, $${i - 2}, $${i - 1}, $${i}, 4326)`);
        }
        if (dt && dt.start) {
          params.push(dt.start);
          where.push(`e.created_at >= $${params.length}::timestamptz`);
        }
        if (dt && dt.end) {
          params.push(dt.end);
          where.push(`e.created_at <= $${params.length}::timestamptz`);
        }
        if (req.query.event_type != null && String(req.query.event_type).trim() !== '') {
          const etRaw = String(req.query.event_type).trim();
          const asNum = Number(etRaw);
          if (Number.isInteger(asNum)) {
            params.push(asNum);
            where.push(`e.event_type = $${params.length}`);
          } else {
            params.push(etRaw);
            where.push(`lower(o.event_type_name) = lower($${params.length})`);
          }
        }

        const whereSql = where.join(' AND ');
        const countQ = `
          SELECT COUNT(*)::int AS total
          FROM public.event e
          JOIN public.event_type o ON o.event_type_id = e.event_type
          WHERE ${whereSql}
        `;
        const dataParams = [...params, page.limit, page.offset];
        const dataQ = `
          SELECT
            e.event_id,
            e.latitude,
            e.longitude,
            e.event_type AS event_type_id,
            o.event_type_name AS event_type,
            o.event_type_name_translations AS event_type_en,
            e.description,
            e.created_at,
            e.photo_urls,
            COALESCE(e.num_agrees, 0) AS num_agrees,
            e.direction,
            ST_AsGeoJSON(e.geom)::jsonb AS geometry
          FROM public.event e
          JOIN public.event_type o ON o.event_type_id = e.event_type
          WHERE ${whereSql}
          ORDER BY e.event_id DESC
          LIMIT $${params.length + 1} OFFSET $${params.length + 2}
        `;

        const [countR, dataR] = await Promise.all([pool.query(countQ, params), pool.query(dataQ, dataParams)]);
        const numberMatched = countR.rows[0] ? countR.rows[0].total : 0;
        const features = dataR.rows.map((row) => ({
          type: 'Feature',
          id: row.event_id,
          geometry: row.geometry || { type: 'Point', coordinates: [Number(row.longitude), Number(row.latitude)] },
          properties: {
            event_id: row.event_id,
            event_type_id: row.event_type_id,
            event_type: row.event_type,
            event_type_en: row.event_type_en || null,
            description: row.description || null,
            created_at: row.created_at ? new Date(row.created_at).toISOString() : null,
            num_agrees: row.num_agrees,
            direction: row.direction ?? null,
            photo_urls: safeParseJsonArray(row.photo_urls),
          },
        }));

        const buildLink = (off) => {
          const usp = new URLSearchParams();
          if (req.query.bbox) usp.set('bbox', String(req.query.bbox));
          if (req.query.datetime) usp.set('datetime', String(req.query.datetime));
          if (req.query.event_type) usp.set('event_type', String(req.query.event_type));
          usp.set('limit', String(page.limit));
          usp.set('offset', String(off));
          return `${baseUrl}/api/ogc/collections/events/items?${usp.toString()}`;
        };

        const links = [
          { href: buildLink(page.offset), rel: 'self', type: 'application/geo+json', title: 'This document' },
          { href: `${baseUrl}/api/ogc/collections/events`, rel: 'collection', type: 'application/json', title: 'Events collection' },
        ];
        if (page.offset + features.length < numberMatched) {
          links.push({ href: buildLink(page.offset + page.limit), rel: 'next', type: 'application/geo+json', title: 'Next page' });
        }
        if (page.offset > 0) {
          links.push({ href: buildLink(Math.max(0, page.offset - page.limit)), rel: 'prev', type: 'application/geo+json', title: 'Previous page' });
        }

        const fc = {
          type: 'FeatureCollection',
          features,
          numberMatched,
          numberReturned: features.length,
          timeStamp: new Date().toISOString(),
          links,
        };
        res.setHeader('X-OGC-Cache', 'MISS');
        return sendWithEtag(req, res, fc, 'application/geo+json; charset=utf-8', cacheKey);
      }

      // Dynamic public PostGIS vector layer collection
      const tables = await listPublicVectorCollections();
      const hitTbl = tables.find((t) => t.table === cid);
      if (!hitTbl) {
        return res.status(404).json({ code: 'NotFound', description: `Collection "${cid}" not found` });
      }
      const safeTable = assertSafeIdent ? assertSafeIdent(hitTbl.table, 'table') : hitTbl.table;
      const safeGeom = assertSafeIdent ? assertSafeIdent(hitTbl.geomColumn || 'geom', 'column') : (hitTbl.geomColumn || 'geom');

      const where = [`t.${safeGeom} IS NOT NULL`, 't.event_type IS NOT NULL', 'o.active = TRUE', `(${getPublicWhere()})`];
      const params = [];
      if (bbox) {
        params.push(bbox.minx, bbox.miny, bbox.maxx, bbox.maxy);
        const i = params.length;
        where.push(`ST_Transform(t.${safeGeom}, 4326) && ST_MakeEnvelope($${i - 3}, $${i - 2}, $${i - 1}, $${i}, 4326)`);
      }
      const whereSql = where.join(' AND ');
      const countQ = `
        SELECT COUNT(*)::int AS total
        FROM public.${safeTable} t
        JOIN public.event_type o ON o.event_type_id = t.event_type
        WHERE ${whereSql}
      `;
      const dataQ = `
        SELECT
          ST_AsGeoJSON(ST_Transform(t.${safeGeom}, 4326))::jsonb AS geometry,
          (to_jsonb(t) - '${safeGeom}') AS properties
        FROM public.${safeTable} t
        JOIN public.event_type o ON o.event_type_id = t.event_type
        WHERE ${whereSql}
        LIMIT $${params.length + 1} OFFSET $${params.length + 2}
      `;
      const [countR, dataR] = await Promise.all([
        pool.query(countQ, params),
        pool.query(dataQ, [...params, page.limit, page.offset]),
      ]);
      const numberMatched = countR.rows[0] ? countR.rows[0].total : 0;
      const features = dataR.rows.map((row, idx) => ({
        type: 'Feature',
        id: row.properties?.gid ?? row.properties?.id ?? row.properties?.ogc_fid ?? (page.offset + idx + 1),
        geometry: row.geometry,
        properties: row.properties,
      }));
      const fc = {
        type: 'FeatureCollection',
        features,
        numberMatched,
        numberReturned: features.length,
        timeStamp: new Date().toISOString(),
        links: [
          { href: `${baseUrl}/api/ogc/collections/${encodeURIComponent(cid)}/items?limit=${page.limit}&offset=${page.offset}`, rel: 'self', type: 'application/geo+json' },
          { href: `${baseUrl}/api/ogc/collections/${encodeURIComponent(cid)}`, rel: 'collection', type: 'application/json' },
        ],
      };
      res.setHeader('X-OGC-Cache', 'MISS');
      return sendWithEtag(req, res, fc, 'application/geo+json; charset=utf-8', cacheKey);
    } catch (e) {
      console.error('[OGC] /items error:', e.message);
      return res.status(500).json({ code: 'InternalServerError', description: 'Failed to query features' });
    }
  });

  // 7) Single Feature Item
  router.get('/api/ogc/collections/:collectionId/items/:featureId', async (req, res) => {
    try {
      const baseUrl = getBaseUrl(req);
      const cid = String(req.params.collectionId || '');
      if (cid !== 'events') {
        return res.status(404).json({ code: 'NotFound', description: `Item lookup is supported for the "events" collection` });
      }
      const fid = parseInt(req.params.featureId, 10);
      if (!Number.isInteger(fid) || fid <= 0) {
        return res.status(400).json({ code: 'InvalidParameterValue', description: 'featureId must be a positive integer' });
      }
      const r = await pool.query(
        `SELECT
           e.event_id, e.latitude, e.longitude, e.event_type AS event_type_id,
           o.event_type_name AS event_type, o.event_type_name_translations AS event_type_en,
           e.description, e.created_at, e.photo_urls, COALESCE(e.num_agrees, 0) AS num_agrees,
           e.direction, ST_AsGeoJSON(e.geom)::jsonb AS geometry
         FROM public.event e
         JOIN public.event_type o ON o.event_type_id = e.event_type
         WHERE e.event_id = $1
           AND COALESCE(e.active, true) = true
           AND COALESCE(o.active, true) = true
           AND (${getPublicWhere()})
         LIMIT 1`,
        [fid]
      );
      if (!r.rowCount) {
        return res.status(404).json({ code: 'NotFound', description: `Feature ${fid} not found` });
      }
      const row = r.rows[0];
      res.setHeader('Content-Type', 'application/geo+json; charset=utf-8');
      return res.json({
        type: 'Feature',
        id: row.event_id,
        geometry: row.geometry || { type: 'Point', coordinates: [Number(row.longitude), Number(row.latitude)] },
        properties: {
          event_id: row.event_id,
          event_type_id: row.event_type_id,
          event_type: row.event_type,
          event_type_en: row.event_type_en || null,
          description: row.description || null,
          created_at: row.created_at ? new Date(row.created_at).toISOString() : null,
          num_agrees: row.num_agrees,
          direction: row.direction ?? null,
          photo_urls: safeParseJsonArray(row.photo_urls),
        },
        links: [
          { href: `${baseUrl}/api/ogc/collections/events/items/${row.event_id}`, rel: 'self', type: 'application/geo+json' },
          { href: `${baseUrl}/api/ogc/collections/events`, rel: 'collection', type: 'application/json' },
        ],
      });
    } catch (e) {
      console.error('[OGC] /items/:fid error:', e.message);
      return res.status(500).json({ code: 'InternalServerError', description: 'Failed to load feature' });
    }
  });

  return { router, invalidateCache };
}

module.exports = {
  createOgcRouter,
  parseBbox,
  parseDatetime,
  parsePagination,
  CONFORMANCE_CLASSES,
};
