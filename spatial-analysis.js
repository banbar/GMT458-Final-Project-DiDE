'use strict';
// Metric distances for the Ankara/Beytepe case study only.
const sql = `
WITH sample AS (
  SELECT e.event_id, e.event_type, t.event_type_name AS label, t.event_type_name_translations AS en, e.geom
  FROM public.event e
  JOIN public.event_type t ON t.event_type_id=e.event_type
  WHERE e.active IS TRUE AND t.active IS TRUE
    AND e.geom IS NOT NULL AND NOT ST_IsEmpty(e.geom)
    AND ($3::int=0 OR e.event_type=$3)
    AND ($4::int=0 OR e.created_at >= now()-make_interval(days => $4))
  ORDER BY e.event_id LIMIT 5001
), groups AS (
  SELECT *, ST_ClusterDBSCAN(ST_Transform(geom,32636),$1::float8,$2::int)
    OVER (ORDER BY event_id) AS cid
  FROM sample WHERE (SELECT count(*) FROM sample)<=5000
)
SELECT (SELECT count(*)::int FROM sample) AS n,
  COALESCE(json_agg(json_build_object('id',event_id,'lat',ST_Y(geom),
    'lng',ST_X(geom),'cid',cid,'label',label,'en',en) ORDER BY event_id),'[]') AS points
FROM groups`;

module.exports = pool => async (req,res) => {
  res.set('Cache-Control','private, no-store');
  const {eps='25',min='5',type='0',days='0'} = req.query;
  const valid = (v,a,b) => typeof v==='string' && /^\d{1,10}$/.test(v) && +v>=a && +v<=b;
  if (!valid(eps,1,500) || !valid(min,2,100) || !valid(type,0,2147483647)
      || !['0','7','30','90'].includes(days)) return res.sendStatus(400);
  try {
    const categories = await pool.query(
      'SELECT event_type_id AS id,event_type_name AS name,event_type_name_translations AS en FROM public.event_type WHERE active IS TRUE ORDER BY 2');
    const {rows:[result]} = await pool.query(sql,[+eps,+min,+type,+days]);
    res.json({...result,types:categories.rows});
  } catch (err) {
    console.error('[spatial-analysis]', err.code);
    res.sendStatus(500);
  }
};
