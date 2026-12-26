'use strict';

function reportLocationError(position, lat, lng, language, now = Date.now()) {
  const valid = (latitude, longitude) =>
    Number.isFinite(latitude) && Number.isFinite(longitude) &&
    Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180;
  const tr = language === 'tr';

  if (!position || !valid(position.latitude, position.longitude) || !valid(lat, lng) ||
      !Number.isFinite(position.timestamp) || Math.abs(now - position.timestamp) > 60000 ||
      !Number.isFinite(position.accuracy) || position.accuracy < 0) {
    return tr ? 'Güncel konum bilgisi gerekli.' : 'A current device location is required.';
  }

  const rad = Math.PI / 180;
  const a = Math.sin((lat - position.latitude) * rad / 2) ** 2 +
    Math.cos(lat * rad) * Math.cos(position.latitude * rad) *
    Math.sin((lng - position.longitude) * rad / 2) ** 2;
  const distance = 6371000 * 2 * Math.asin(Math.sqrt(Math.min(1, Math.max(0, a))));

  if (distance > 25) {
    return tr ? 'Nokta mevcut konumunuzdan en fazla 25 metre uzakta olabilir.' :
      'The point must be within 25 metres of your current location.';
  }
  return null;
}

function isContributionWithinRange(distance) {
  return distance != null && Number.isFinite(Number(distance)) && Number(distance) <= 25;
}

async function checkBoundary(lng, lat, { mode, pool, polygonTable, boundaryTable, assertSafeIdent, logger = console }) {
  if (!mode) return true;
  if (!Number.isFinite(lng) || !Number.isFinite(lat)) return false;
  try {
    if (mode === 'aggregation') {
      const polyTable = assertSafeIdent(polygonTable, 'table');
      const q = `SELECT 1 FROM public.${polyTable} WHERE ST_Contains(geom, ST_SetSRID(ST_MakePoint($1,$2),4326)) LIMIT 1`;
      const r = await pool.query(q, [lng, lat]);
      return r.rowCount > 0;
    } else if (mode === 'intersection') {
      // Both spatial layers must contain the point.
      const polyTable = assertSafeIdent(polygonTable, 'table');
      const q = `SELECT 1
                  WHERE EXISTS (SELECT 1 FROM public.${polyTable} WHERE ST_Contains(geom, ST_SetSRID(ST_MakePoint($1,$2),4326)))
                    AND EXISTS (SELECT 1 FROM public.${boundaryTable} WHERE ST_Contains(geom, ST_SetSRID(ST_MakePoint($1,$2),4326)))`;
      const r = await pool.query(q, [lng, lat]);
      return r.rowCount > 0;
    } else {
      const q = `SELECT 1 FROM public.${boundaryTable} WHERE ST_Contains(geom, ST_SetSRID(ST_MakePoint($1,$2),4326)) LIMIT 1`;
      const r = await pool.query(q, [lng, lat]);
      return r.rowCount > 0;
    }
  } catch (e) {
    logger.warn('[BOUNDARY] isInsideBoundary error:', e.message);
    return true; // Preserve the existing fallback when the query fails.
  }
}

async function publicEventTypes(req, res, pool, getErrorMessage, logger = console) {
  try {
    const r = await pool.query(`
      SELECT event_type_id, event_type_name, event_type_name_translations, "public_" AS "public",
             is_point, is_line, is_polygon,
             COALESCE(time_dependent, false) AS time_dependent, valid_time
      FROM event_type
      WHERE COALESCE(active,true)=true AND COALESCE("public_",false)=true
      ORDER BY event_type_id
    `);
    res.json(r.rows);
  } catch (e) {
    logger.error('GET /api/public/event_types error:', e);
    res.status(500).json({ error: 'sunucu_hatasi', message: getErrorMessage(req, 'sunucu_hatasi') });
  }
}

async function personalCsv(req, res, pool, getErrorMessage, logger = console) {
  try {
    if (req.user.role !== 'user') {
      return res.status(403).json({ error: 'yetkisiz', message: getErrorMessage(req, 'yetkisiz') });
    }
    // Personal export: no proximity, active-state or aggregation filter.
    const { rows } = await pool.query(`SELECT o.event_id, l.event_type_name,
      o.description, o.latitude, o.longitude, o.created_at,
      COALESCE(o.active,true) AS active, COALESCE(o.num_agrees,0) AS num_agrees
      FROM event o LEFT JOIN event_type l ON l.event_type_id = o.event_type
      WHERE o.created_by_id = $1 ORDER BY o.event_id`, [req.user.id]);
    const columns = ['event_id','event_type_name','description','latitude','longitude','created_at','active','num_agrees'];
    const cell = value => {
      let text = value == null ? '' : value instanceof Date ? value.toISOString() : String(value);
      // Prevent spreadsheet formula injection in user-entered text.
      if (typeof value === 'string' && /^[\s\uFEFF]*[=+\-@\t\r\n]/.test(text)) text = "'" + text;
      return '"' + text.replace(/"/g, '""') + '"';
    };
    const csv = '\uFEFF' + [columns.join(','), ...rows.map(row => columns.map(key => cell(row[key])).join(','))].join('\r\n') + '\r\n';
    const username = String(req.user.username || 'user').replace(/[^a-zA-Z0-9_-]/g, '_');
    res.set('Cache-Control', 'no-store');
    res.set('Content-Type', 'text/csv; charset=utf-8');
    res.set('Content-Disposition', `attachment; filename="dide_${username}_${new Date().toISOString().slice(0,10)}.csv"`);
    return res.send(csv);
  } catch (e) {
    logger.error('GET /api/me/export.csv error:', e);
    return res.status(500).json({ error: 'veritabani_hatasi', message: getErrorMessage(req, 'veritabani_hatasi') });
  }
}

module.exports = { reportLocationError, isContributionWithinRange, checkBoundary, publicEventTypes, personalCsv };
