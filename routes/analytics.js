// routes/analytics.js
// Spatial Heatmap & Analytics Dashboard API for DiDE (GMT 458 Final Project)
// Provides PostGIS-powered heatmap points, KPI/category/temporal/hotspot analytics,
// CSV export, and health check endpoints with optional in-memory TTL caching.

const express = require('express');

/**
 * Parse a bounding box query string "minLng,minLat,maxLng,maxLat".
 * Returns null if absent or invalid.
 */
function parseBbox(raw) {
  if (!raw || typeof raw !== 'string') return null;
  const parts = raw.split(',').map((s) => Number(s.trim()));
  if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n))) return null;
  const [minLng, minLat, maxLng, maxLat] = parts;
  if (minLng < -180 || maxLng > 180 || minLat < -90 || maxLat > 90) return null;
  if (minLng >= maxLng || minLat >= maxLat) return null;
  return { minLng, minLat, maxLng, maxLat };
}

/**
 * Parse an ISO date or YYYY-MM-DD string into a valid Date, or null.
 */
function parseDateParam(raw) {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const d = new Date(trimmed);
  if (Number.isNaN(d.getTime())) return null;
  return d;
}

/**
 * Escape a single CSV cell according to RFC 4180.
 */
function escapeCsvCell(val) {
  if (val === null || val === undefined) return '';
  const str = String(val);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function toCsvRow(values) {
  return values.map(escapeCsvCell).join(',');
}

/**
 * Build parameterized SQL WHERE clause & values for event analytics queries.
 */
function buildEventFilterSql({
  isAnon,
  showGoodOnLogin = true,
  showBadOnLogin = false,
  eventTypeId = null,
  startDate = null,
  endDate = null,
  bbox = null,
}) {
  const conditions = ['COALESCE(o.active, true) = true'];
  const params = [];

  if (isAnon) {
    if (showGoodOnLogin && !showBadOnLogin) {
      conditions.push('COALESCE(l."public_", false) = true');
    } else if (!showGoodOnLogin && showBadOnLogin) {
      conditions.push('COALESCE(l."public_", false) = false');
    } else if (!showGoodOnLogin && !showBadOnLogin) {
      conditions.push('1 = 0');
    }
  }

  if (Number.isInteger(eventTypeId) && eventTypeId > 0) {
    params.push(eventTypeId);
    conditions.push(`o.event_type = $${params.length}`);
  }

  if (startDate instanceof Date) {
    params.push(startDate.toISOString());
    conditions.push(`o.created_at >= $${params.length}::timestamptz`);
  }

  if (endDate instanceof Date) {
    // Include the entire end day when YYYY-MM-DD (midnight UTC) is passed
    const endCopy = new Date(endDate.getTime());
    if (
      endCopy.getUTCHours() === 0 &&
      endCopy.getUTCMinutes() === 0 &&
      endCopy.getUTCSeconds() === 0
    ) {
      endCopy.setUTCHours(23, 59, 59, 999);
    }
    params.push(endCopy.toISOString());
    conditions.push(`o.created_at <= $${params.length}::timestamptz`);
  }

  if (bbox) {
    params.push(bbox.minLng, bbox.minLat, bbox.maxLng, bbox.maxLat);
    const p1 = params.length - 3;
    const p2 = params.length - 2;
    const p3 = params.length - 1;
    const p4 = params.length;
    conditions.push(
      `COALESCE(o.geom, ST_SetSRID(ST_MakePoint(o.longitude, o.latitude), 4326)) && ST_MakeEnvelope($${p1}, $${p2}, $${p3}, $${p4}, 4326)`
    );
  }

  return {
    whereSql: conditions.join(' AND '),
    params,
  };
}

/**
 * Simple in-memory TTL cache for analytics read endpoints.
 */
class TtlCache {
  constructor(ttlMs = 15000, maxEntries = 200) {
    this.ttlMs = Math.max(0, Number(ttlMs) || 0);
    this.maxEntries = maxEntries;
    this.store = new Map();
  }

  get(key) {
    if (this.ttlMs <= 0) return null;
    const entry = this.store.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return null;
    }
    return entry.value;
  }

  set(key, value) {
    if (this.ttlMs <= 0) return;
    if (this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) this.store.delete(oldestKey);
    }
    this.store.set(key, { value, expiresAt: Date.now() + this.ttlMs });
  }

  clear() {
    this.store.clear();
  }
}

/**
 * Factory creating the Analytics & Heatmap Express Router.
 */
function createAnalyticsRouter({
  pool,
  tryAuth,
  showGoodOnLogin = true,
  showBadOnLogin = false,
  cacheTtlMs = Number(process.env.ANALYTICS_CACHE_TTL_MS ?? 15000),
}) {
  const router = express.Router();
  const cache = new TtlCache(cacheTtlMs);

  function extractFilters(req) {
    const isAnon = !req.user;
    const rawType = req.query.event_type_id;
    const eventTypeId =
      rawType !== undefined && rawType !== '' && Number.isInteger(Number(rawType))
        ? Number(rawType)
        : null;
    const startDate = parseDateParam(req.query.start_date);
    const endDate = parseDateParam(req.query.end_date);
    const bbox = parseBbox(req.query.bbox);
    const weight = req.query.weight === 'agrees' ? 'agrees' : 'uniform';
    const gridDeg = Math.min(
      0.1,
      Math.max(0.0005, Number(req.query.grid_deg) || 0.002)
    );
    return { isAnon, eventTypeId, startDate, endDate, bbox, weight, gridDeg };
  }

  /**
   * GET /api/health
   * Lightweight health check for Docker, Render/AWS, and CI/CD smoke tests.
   */
  router.get('/health', async (_req, res) => {
    const started = Date.now();
    try {
      await pool.query('SELECT 1');
      res.json({
        status: 'ok',
        db: 'connected',
        uptime_sec: Math.round(process.uptime()),
        db_latency_ms: Date.now() - started,
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      res.status(503).json({
        status: 'error',
        db: 'disconnected',
        error: err.message,
      });
    }
  });

  /**
   * GET /api/analytics/heatmap
   * Returns lightweight [lat, lng, intensity] tuples for Leaflet.heat.
   */
  router.get('/analytics/heatmap', tryAuth, async (req, res) => {
    const filters = extractFilters(req);
    if (filters.isAnon && !showGoodOnLogin && !showBadOnLogin) {
      return res.status(401).json({ error: 'unauthenticated' });
    }

    const cacheKey = `hm:${JSON.stringify({
      anon: filters.isAnon,
      t: filters.eventTypeId,
      s: filters.startDate?.toISOString() || '',
      e: filters.endDate?.toISOString() || '',
      b: filters.bbox || '',
      w: filters.weight,
    })}`;
    const cached = cache.get(cacheKey);
    if (cached) {
      res.set('X-Cache', 'HIT');
      return res.json(cached);
    }

    try {
      const { whereSql, params } = buildEventFilterSql({
        isAnon: filters.isAnon,
        showGoodOnLogin,
        showBadOnLogin,
        eventTypeId: filters.eventTypeId,
        startDate: filters.startDate,
        endDate: filters.endDate,
        bbox: filters.bbox,
      });

      const q = `
        SELECT
          o.latitude,
          o.longitude,
          COALESCE(o.num_agrees, 0) AS num_agrees,
          o.created_at
        FROM public.event o
        LEFT JOIN public.event_type l ON l.event_type_id = o.event_type
        WHERE ${whereSql}
          AND o.latitude IS NOT NULL
          AND o.longitude IS NOT NULL
        ORDER BY o.created_at ASC
      `;
      const { rows } = await pool.query(q, params);

      let maxWeight = 1;
      if (filters.weight === 'agrees') {
        for (const r of rows) {
          const w = 1 + Number(r.num_agrees || 0);
          if (w > maxWeight) maxWeight = w;
        }
      }

      const points = rows.map((r) => {
        const rawW = filters.weight === 'agrees' ? 1 + Number(r.num_agrees || 0) : 1;
        const intensity = Number((rawW / maxWeight).toFixed(3));
        return [Number(r.latitude), Number(r.longitude), intensity];
      });

      const timestamps = rows.map((r) =>
        r.created_at ? new Date(r.created_at).getTime() : null
      );

      const payload = {
        count: points.length,
        weight_mode: filters.weight,
        points,
        timestamps,
      };
      cache.set(cacheKey, payload);
      res.set('X-Cache', 'MISS');
      res.json(payload);
    } catch (err) {
      console.error('[ANALYTICS] /heatmap error:', err);
      res.status(500).json({ error: 'analytics_heatmap_failed', message: err.message });
    }
  });

  /**
   * GET /api/analytics/summary
   * Returns KPI metrics, category breakdown, daily time-series,
   * PostGIS spatial extent/centroid, and top spatial hotspot grid clusters.
   */
  router.get('/analytics/summary', tryAuth, async (req, res) => {
    const filters = extractFilters(req);
    if (filters.isAnon && !showGoodOnLogin && !showBadOnLogin) {
      return res.status(401).json({ error: 'unauthenticated' });
    }

    const cacheKey = `sum:${JSON.stringify({
      anon: filters.isAnon,
      t: filters.eventTypeId,
      s: filters.startDate?.toISOString() || '',
      e: filters.endDate?.toISOString() || '',
      b: filters.bbox || '',
      g: filters.gridDeg,
    })}`;
    const cached = cache.get(cacheKey);
    if (cached) {
      res.set('X-Cache', 'HIT');
      return res.json(cached);
    }

    try {
      const { whereSql, params } = buildEventFilterSql({
        isAnon: filters.isAnon,
        showGoodOnLogin,
        showBadOnLogin,
        eventTypeId: filters.eventTypeId,
        startDate: filters.startDate,
        endDate: filters.endDate,
        bbox: filters.bbox,
      });

      const kpiQuery = `
        SELECT
          COUNT(*)::int AS total_events,
          COUNT(*) FILTER (WHERE o.created_at >= NOW() - INTERVAL '7 days')::int AS last_7_days,
          COUNT(*) FILTER (WHERE o.created_at >= NOW() - INTERVAL '30 days')::int AS last_30_days,
          COALESCE(SUM(COALESCE(o.num_agrees, 0)), 0)::int AS total_agrees,
          COUNT(DISTINCT o.event_type)::int AS distinct_types,
          COUNT(DISTINCT o.created_by_id)::int AS active_contributors,
          COUNT(*) FILTER (
            WHERE COALESCE(o.photo_urls, '[]') <> '[]'
               OR COALESCE(o.video_urls, '[]') <> '[]'
          )::int AS events_with_media,
          ST_X(ST_Centroid(ST_Collect(COALESCE(o.geom, ST_SetSRID(ST_MakePoint(o.longitude, o.latitude), 4326))))) AS centroid_lng,
          ST_Y(ST_Centroid(ST_Collect(COALESCE(o.geom, ST_SetSRID(ST_MakePoint(o.longitude, o.latitude), 4326))))) AS centroid_lat
        FROM public.event o
        LEFT JOIN public.event_type l ON l.event_type_id = o.event_type
        WHERE ${whereSql}
      `;

      const byCategoryQuery = `
        SELECT
          o.event_type AS event_type_id,
          COALESCE(l.event_type_name, 'Uncategorized') AS name,
          l.event_type_name_translations AS name_en,
          COALESCE(l."public_", false) AS is_public,
          COUNT(*)::int AS count,
          COALESCE(SUM(COALESCE(o.num_agrees, 0)), 0)::int AS agrees
        FROM public.event o
        LEFT JOIN public.event_type l ON l.event_type_id = o.event_type
        WHERE ${whereSql}
        GROUP BY o.event_type, l.event_type_name, l.event_type_name_translations, l."public_"
        ORDER BY count DESC, name ASC
      `;

      const timelineQuery = `
        SELECT
          TO_CHAR(DATE_TRUNC('day', o.created_at AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS day,
          COUNT(*)::int AS count,
          COALESCE(SUM(COALESCE(o.num_agrees, 0)), 0)::int AS agrees
        FROM public.event o
        LEFT JOIN public.event_type l ON l.event_type_id = o.event_type
        WHERE ${whereSql} AND o.created_at IS NOT NULL
        GROUP BY 1
        ORDER BY 1 ASC
      `;

      const gridParamIdx = params.length + 1;
      const hotspotsQuery = `
        WITH pts AS (
          SELECT
            COALESCE(o.geom, ST_SetSRID(ST_MakePoint(o.longitude, o.latitude), 4326)) AS g,
            COALESCE(o.num_agrees, 0) AS agrees
          FROM public.event o
          LEFT JOIN public.event_type l ON l.event_type_id = o.event_type
          WHERE ${whereSql}
            AND o.latitude IS NOT NULL
            AND o.longitude IS NOT NULL
        )
        SELECT
          ROUND(ST_Y(ST_SnapToGrid(g, $${gridParamIdx}))::numeric, 5)::float AS lat,
          ROUND(ST_X(ST_SnapToGrid(g, $${gridParamIdx}))::numeric, 5)::float AS lng,
          COUNT(*)::int AS count,
          SUM(agrees)::int AS agrees
        FROM pts
        GROUP BY ST_SnapToGrid(g, $${gridParamIdx})
        ORDER BY count DESC, agrees DESC
        LIMIT 8
      `;

      const [kpiRes, catRes, timeRes, hotRes] = await Promise.all([
        pool.query(kpiQuery, params),
        pool.query(byCategoryQuery, params),
        pool.query(timelineQuery, params),
        pool.query(hotspotsQuery, [...params, filters.gridDeg]),
      ]);

      const k = kpiRes.rows[0] || {};
      const total = Number(k.total_events || 0);
      const withMedia = Number(k.events_with_media || 0);

      const payload = {
        kpis: {
          total_events: total,
          last_7_days: Number(k.last_7_days || 0),
          last_30_days: Number(k.last_30_days || 0),
          total_agrees: Number(k.total_agrees || 0),
          distinct_types: Number(k.distinct_types || 0),
          active_contributors: Number(k.active_contributors || 0),
          media_coverage_pct: total > 0 ? Math.round((withMedia / total) * 100) : 0,
        },
        spatial: {
          centroid:
            k.centroid_lat != null && k.centroid_lng != null
              ? { lat: Number(k.centroid_lat), lng: Number(k.centroid_lng) }
              : null,
          grid_deg: filters.gridDeg,
        },
        by_category: catRes.rows,
        timeline: timeRes.rows,
        hotspots: hotRes.rows,
        generated_at: new Date().toISOString(),
      };

      cache.set(cacheKey, payload);
      res.set('X-Cache', 'MISS');
      res.json(payload);
    } catch (err) {
      console.error('[ANALYTICS] /summary error:', err);
      res.status(500).json({ error: 'analytics_summary_failed', message: err.message });
    }
  });

  /**
   * GET /api/analytics/export.csv
   * Streams filtered events as RFC 4180 CSV with UTF-8 BOM (Excel friendly).
   */
  router.get('/analytics/export.csv', tryAuth, async (req, res) => {
    const filters = extractFilters(req);
    if (filters.isAnon && !showGoodOnLogin && !showBadOnLogin) {
      return res.status(401).json({ error: 'unauthenticated' });
    }

    try {
      const { whereSql, params } = buildEventFilterSql({
        isAnon: filters.isAnon,
        showGoodOnLogin,
        showBadOnLogin,
        eventTypeId: filters.eventTypeId,
        startDate: filters.startDate,
        endDate: filters.endDate,
        bbox: filters.bbox,
      });

      const q = `
        SELECT
          o.event_id,
          COALESCE(l.event_type_name, '') AS event_type_name,
          COALESCE(l.event_type_name_translations, '') AS event_type_name_en,
          o.latitude,
          o.longitude,
          COALESCE(o.num_agrees, 0) AS num_agrees,
          o.created_at,
          COALESCE(o.description, '') AS description
        FROM public.event o
        LEFT JOIN public.event_type l ON l.event_type_id = o.event_type
        WHERE ${whereSql}
        ORDER BY o.created_at DESC
        LIMIT 50000
      `;
      const { rows } = await pool.query(q, params);

      const header = toCsvRow([
        'event_id',
        'event_type_name',
        'event_type_name_en',
        'latitude',
        'longitude',
        'num_agrees',
        'created_at',
        'description',
      ]);
      const lines = [header];
      for (const r of rows) {
        lines.push(
          toCsvRow([
            r.event_id,
            r.event_type_name,
            r.event_type_name_en,
            r.latitude,
            r.longitude,
            r.num_agrees,
            r.created_at ? new Date(r.created_at).toISOString() : '',
            r.description,
          ])
        );
      }

      const bom = '\uFEFF';
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="dide_analytics_${new Date().toISOString().slice(0, 10)}.csv"`
      );
      res.send(bom + lines.join('\r\n'));
    } catch (err) {
      console.error('[ANALYTICS] /export.csv error:', err);
      res.status(500).json({ error: 'analytics_export_failed', message: err.message });
    }
  });

  // Expose cache clearing hook for write operations or tests
  router.clearAnalyticsCache = () => cache.clear();

  return router;
}

module.exports = {
  createAnalyticsRouter,
  parseBbox,
  parseDateParam,
  escapeCsvCell,
  toCsvRow,
  buildEventFilterSql,
  TtlCache,
};
