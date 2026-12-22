'use strict';
/* Hotspot detection for supervisors.
 *
 * GET /api/admin/hotspots?eps=250&minpts=5&event_type=1,2&from=2026-01-01&to=2026-12-31
 *
 * DBSCAN (PostGIS ST_ClusterDBSCAN) groups events that are densely packed in space.
 * Unlike the thematic grid map it needs no aggregation layer, and isolated events are
 * reported as noise instead of being forced into a cell.
 *
 * Results are kept in a small in-memory cache (HOTSPOT_CACHE_MS, 0 = off) because
 * several supervisors usually look at the same default parameters.
 */

const LIMITS = {
  eps:    { min: 10, max: 5000, def: 250 },  // metres
  minpts: { min: 2,  max: 200,  def: 5 }     // events, the event itself included
};
const MAX_TYPES = 50;
const MAX_CACHE_ENTRIES = 100;

function parseNumber(raw, { min, max, def }, integer) {
  if (raw === undefined || raw === '') return def;
  const n = Number(raw);
  if (typeof raw !== 'string' || !Number.isFinite(n) || n < min || n > max) return null;
  if (integer && !Number.isInteger(n)) return null;
  return n;
}

// Accepts only real calendar dates in YYYY-MM-DD form (2026-02-30 is refused).
function parseDate(raw) {
  if (raw === undefined || raw === '') return undefined;
  if (typeof raw !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null;
  const d = new Date(`${raw}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === raw ? raw : null;
}

function parseTypes(raw) {
  if (raw === undefined || raw === '') return undefined;
  if (typeof raw !== 'string') return null;
  const parts = raw.split(',');
  if (parts.length > MAX_TYPES || !parts.every(p => /^[1-9]\d{0,8}$/.test(p))) return null;
  return [...new Set(parts.map(Number))].sort((a, b) => a - b);
}

/** Validates the query string. Returns { params } or { invalid: <parameter name> }. */
function parseHotspotQuery(query = {}) {
  const eps = parseNumber(query.eps, LIMITS.eps, false);
  if (eps === null) return { invalid: 'eps' };
  const minpts = parseNumber(query.minpts, LIMITS.minpts, true);
  if (minpts === null) return { invalid: 'minpts' };
  const types = parseTypes(query.event_type);
  if (types === null) return { invalid: 'event_type' };
  const from = parseDate(query.from);
  if (from === null) return { invalid: 'from' };
  const to = parseDate(query.to);
  if (to === null || (from && to && from > to)) return { invalid: 'to' };
  return { params: { eps, minpts, types, from, to } };
}

/** Builds the parameterised SQL statement. User input only ever goes into `values`. */
function buildHotspotQuery({ eps, minpts, types, from, to }) {
  const values = [eps, minpts];
  const where = ['COALESCE(e.active, true) = true', 'e.geom IS NOT NULL'];
  if (types) { values.push(types); where.push(`e.event_type = ANY($${values.length}::int[])`); }
  if (from)  { values.push(from);  where.push(`e.created_at >= $${values.length}::date`); }
  if (to)    { values.push(to);    where.push(`e.created_at < $${values.length}::date + 1`); }

  const text = `
    WITH src AS MATERIALIZED (
      SELECT e.event_id, e.event_type, e.created_at, e.geom
        FROM public.event e
       WHERE ${where.join(' AND ')}
    ),
    -- eps is in metres, so distances are measured in the UTM zone of the data's centre
    zone AS (
      SELECT (CASE WHEN avg(ST_Y(geom)) < 0 THEN 32700 ELSE 32600 END
              + LEAST(60, floor((avg(ST_X(geom)) + 180) / 6)::int + 1)) AS srid
        FROM src
    ),
    pts AS MATERIALIZED (
      SELECT s.event_id, s.event_type, s.created_at, ST_Transform(s.geom, z.srid) AS g
        FROM src s CROSS JOIN zone z
    ),
    labelled AS MATERIALIZED (
      SELECT *, ST_ClusterDBSCAN(g, eps := $1::float8, minpoints := $2::int) OVER () AS cid
        FROM pts
    ),
    hulls AS (
      SELECT cid, count(*)::int AS n, min(created_at) AS first_at, max(created_at) AS last_at,
             -- the buffer turns single-place and collinear clusters into polygons too
             ST_Buffer(ST_ConvexHull(ST_Collect(g)), $1::float8 / 2, 4) AS hull,
             ST_Centroid(ST_Collect(g)) AS centre
        FROM labelled WHERE cid IS NOT NULL GROUP BY cid
    ),
    mix AS (
      SELECT cid, jsonb_agg(jsonb_build_object(
               'id', event_type, 'name', event_type_name,
               'name_en', event_type_name_translations, 'count', n
             ) ORDER BY n DESC, event_type) AS types
        FROM (SELECT l.cid, l.event_type, t.event_type_name, t.event_type_name_translations,
                     count(*)::int AS n
                FROM labelled l LEFT JOIN public.event_type t ON t.event_type_id = l.event_type
               WHERE l.cid IS NOT NULL
               GROUP BY 1, 2, 3, 4) q
       GROUP BY cid
    )
    SELECT (SELECT count(*)::int FROM labelled) AS total,
           (SELECT count(*)::int FROM labelled WHERE cid IS NULL) AS noise,
           COALESCE((
             SELECT jsonb_agg(jsonb_build_object(
                      'count', h.n,
                      'first_at', h.first_at,
                      'last_at', h.last_at,
                      'area_ha', round((ST_Area(h.hull) / 10000)::numeric, 2),
                      -- from the unrounded area: rounding matters for very small hotspots
                      'density_ha', round((h.n * 10000 / ST_Area(h.hull))::numeric, 2),
                      'types', m.types,
                      'centre', ST_AsGeoJSON(ST_Transform(h.centre, 4326), 6)::jsonb,
                      'geometry', ST_AsGeoJSON(ST_Transform(h.hull, 4326), 6)::jsonb
                    ) ORDER BY h.n DESC, h.cid)
               FROM hulls h JOIN mix m USING (cid)
           ), '[]'::jsonb) AS clusters`;
  return { text, values };
}

function toFeatureCollection(row, params) {
  return {
    type: 'FeatureCollection',
    params: {
      eps: params.eps, minpts: params.minpts, event_type: params.types || null,
      from: params.from || null, to: params.to || null
    },
    summary: {
      total: row.total,
      clustered: row.total - row.noise,
      noise: row.noise,
      hotspots: row.clusters.length
    },
    computed_at: new Date().toISOString(),
    features: row.clusters.map(({ geometry, centre, ...props }, i) => ({
      type: 'Feature',
      geometry,
      properties: { rank: i + 1, ...props, centre: centre.coordinates }
    }))
  };
}

/** Remembers promises, so identical requests arriving together share one database query. */
function createCache(ttlMs, now = Date.now) {
  const entries = new Map();
  return {
    get(key, compute) {
      if (!(ttlMs > 0)) return { hit: false, value: compute() };
      const found = entries.get(key);
      if (found && now() - found.at < ttlMs) return { hit: true, value: found.value };
      entries.delete(key);
      if (entries.size >= MAX_CACHE_ENTRIES) entries.delete(entries.keys().next().value);
      const entry = { at: now(), value: compute() };
      entries.set(key, entry);
      // a failed query must not be remembered
      entry.value.catch(() => { if (entries.get(key) === entry) entries.delete(key); });
      return { hit: false, value: entry.value };
    }
  };
}

function registerHotspotRoutes(app, { pool, adminOnly, getErrorMessage }) {
  const raw = String(process.env.HOTSPOT_CACHE_MS ?? '').trim();
  const ttl = raw === '' ? 30000 : Number(raw);
  const cache = createCache(Number.isFinite(ttl) ? ttl : 30000);

  app.get('/api/admin/hotspots', adminOnly, async (req, res) => {
    const { params, invalid } = parseHotspotQuery(req.query);
    if (invalid) {
      return res.status(400).json({
        error: 'gecersiz_istek', parameter: invalid, message: getErrorMessage(req, 'hotspotInvalid')
      });
    }
    try {
      const { hit, value } = cache.get(JSON.stringify(params), async () => {
        const { rows } = await pool.query(buildHotspotQuery(params));
        return toFeatureCollection(rows[0], params);
      });
      const body = await value;
      res.set('Cache-Control', 'no-store');
      res.set('X-Hotspot-Cache', hit ? 'HIT' : 'MISS');
      return res.json(body);
    } catch (e) {
      console.error('GET /api/admin/hotspots error:', e.message);
      return res.status(500).json({ error: 'sunucu_hatasi', message: getErrorMessage(req, 'sunucu_hatasi') });
    }
  });
}

module.exports = { LIMITS, parseHotspotQuery, buildHotspotQuery, toFeatureCollection, createCache, registerHotspotRoutes };
