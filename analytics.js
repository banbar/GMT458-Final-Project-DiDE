// Ankara case study. UTM 36N provides metre units for the distance threshold.
const sql = `
  WITH selected AS (
    SELECT e.event_id AS id, e.active, e.geom, e.event_type AS type,
           t.event_type_name AS label, t.event_type_name_translations AS en,
           (e.created_at AT TIME ZONE 'Europe/Istanbul')::date AS day
    FROM public.event e LEFT JOIN public.event_type t ON t.event_type_id=e.event_type
    WHERE e.geom IS NOT NULL AND NOT ST_IsEmpty(e.geom)
      AND ($6::boolean IS NULL OR e.active=$6)
      AND ($7::text IS NULL OR ST_Covers(ST_SetSRID(ST_GeomFromGeoJSON($7::text),4326),e.geom))
      AND ($3::integer IS NULL OR e.event_type=$3)
      AND ($4::date IS NULL OR e.created_at >= ($4::date::timestamp AT TIME ZONE 'Europe/Istanbul'))
      AND ($5::date IS NULL OR e.created_at < (($5::date+1)::timestamp AT TIME ZONE 'Europe/Istanbul'))
  )
  SELECT id, active, type, label, en, to_char(day,'YYYY-MM-DD') AS day,
         ST_X(geom) AS lon, ST_Y(geom) AS lat,
         ST_ClusterDBSCAN(ST_Transform(geom,32636), $1::float8, $2::int)
         OVER (ORDER BY id) AS cluster
  FROM selected ORDER BY id`;

function validDay(day) {
  if (!day) return true;
  if (typeof day !== 'string' || !/^[1-9]\d{3}-\d\d-\d\d$/.test(day)) return false;
  const date = new Date(day);
  return Number.isFinite(+date) && date.toISOString().startsWith(day);
}

// Leaflet submits an open ring in [longitude, latitude] order.
function polygon(raw) {
  if (typeof raw !== 'string' || raw.length > 4000) throw Error();
  const ring = JSON.parse(raw);
  if (!Array.isArray(ring) || ring.length < 3 || ring.length > 64 ||
      !ring.every(p => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite)
        && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90)) throw Error();
  return JSON.stringify({type:'Polygon',coordinates:[[...ring,ring[0]]]});
}

module.exports = function register(app, adminOnly, pool) {
  app.get('/api/admin/analytics', adminOnly, async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const {eps='2000', min='3', type='', from='', to='', state='active', area=''} = req.query;
    let shape = null;
    try { if (area !== '') shape = polygon(area); }
    catch { return res.status(400).json({error:'invalid_area'}); }
    const integer = (v, limit) => typeof v === 'string' && /^[1-9]\d*$/.test(v) && +v <= limit;
    if (!['active','inactive','all'].includes(state) || !integer(eps,50000) || !integer(min,500) || (type !== '' && !integer(type,2147483647))
        || !validDay(from) || !validDay(to) || (from && to && from > to))
      return res.status(400).json({error:'invalid_filters'});
    try {
      let km2 = null;
      if (shape) {
        const check = await pool.query(`
          SELECT CASE WHEN ST_IsValid(g) THEN ST_Area(g::geography)/1000000 END AS km2
          FROM (SELECT ST_SetSRID(ST_GeomFromGeoJSON($1::text),4326) AS g) AS shape`,[shape]);
        km2 = Number(check.rows[0]?.km2);
        if (!(km2 > 0)) return res.status(400).json({error:'invalid_area'});
      }
      const active = state === 'all' ? null : state === 'active';
      const result = await pool.query(sql,[+eps,+min,type || null,from || null,to || null,active,shape]);
      const types = await pool.query('SELECT event_type_id AS id, event_type_name AS label, event_type_name_translations AS en FROM public.event_type ORDER BY event_type_id');
      res.json({km2, points: result.rows, types: types.rows});
    } catch (err) {
      console.error('[analytics]',err.message);
      res.status(500).json({error:'analytics_failed'});
    }
  });
};
