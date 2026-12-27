-- Replace 2 with an existing event ID in pgAdmin.
WITH anchor AS (
  SELECT event_type, geom,
         coalesce(occurred_at,(weather->>'eventTime')::timestamptz,created_at) AS cutoff
  FROM public.event WHERE event_id=2 AND coalesce(active,true)
), nearby AS (
  SELECT coalesce(e.occurred_at,(e.weather->>'eventTime')::timestamptz,e.created_at) AS ts,
         a.cutoff
  FROM anchor a JOIN public.event e ON e.event_type=a.event_type
   AND coalesce(e.active,true)
   AND ST_DWithin(e.geom::geography,a.geom::geography,100)
)
SELECT (ts AT TIME ZONE 'Europe/Istanbul')::date AS local_day, count(*) AS reports
FROM nearby WHERE ts<=cutoff AND (ts AT TIME ZONE 'Europe/Istanbul')::date
 >= (cutoff AT TIME ZONE 'Europe/Istanbul')::date - 89
GROUP BY 1 ORDER BY 1 DESC;
