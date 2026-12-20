// Ankara case study. UTM 36N provides metre units for the distance threshold.
const sql = `
  WITH selected AS (
    SELECT e.event_id AS id, e.geom, e.event_type AS type,
           t.event_type_name AS label, t.event_type_name_translations AS en,
           (e.created_at AT TIME ZONE 'Europe/Istanbul')::date AS day
    FROM public.event e LEFT JOIN public.event_type t ON t.event_type_id=e.event_type
    WHERE e.active IS TRUE AND e.geom IS NOT NULL
      AND ($3::integer IS NULL OR e.event_type=$3)
      AND ($4::date IS NULL OR e.created_at >= ($4::date::timestamp AT TIME ZONE 'Europe/Istanbul'))
      AND ($5::date IS NULL OR e.created_at < (($5::date+1)::timestamp AT TIME ZONE 'Europe/Istanbul'))
  )
  SELECT id, type, label, en, to_char(day,'YYYY-MM-DD') AS day,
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

module.exports = function register(app, adminOnly, pool) {
  app.get('/api/admin/analytics', adminOnly, async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const {eps='2000', min='3', type='', from='', to=''} = req.query;
    const integer = (v, limit) => typeof v === 'string' && /^[1-9]\d*$/.test(v) && +v <= limit;
    if (!integer(eps,50000) || !integer(min,500) || (type !== '' && !integer(type,2147483647))
        || !validDay(from) || !validDay(to) || (from && to && from > to))
      return res.status(400).json({error:'invalid_filters'});
    try {
      const result = await pool.query(sql,[+eps,+min,type || null,from || null,to || null]);
      const types = await pool.query('SELECT event_type_id AS id, event_type_name AS label, event_type_name_translations AS en FROM public.event_type ORDER BY event_type_id');
      res.json({points: result.rows, types: types.rows});
    } catch (err) {
      console.error('[analytics]',err.message);
      res.status(500).json({error:'analytics_failed'});
    }
  });
};
