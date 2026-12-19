-- Spreads the synthetic LOADTEST events over the event types that a
-- supervisor defined in the admin panel, so the map shows several types
-- instead of one. Only rows with description 'LOADTEST' are changed.
-- Types are looked up by their English name, so the script works on any
-- database where the supervisor created them (local Docker or Neon).
--   docker exec -i dide-db psql -U postgres -d dide_db < performance/distribute_event_types.sql
BEGIN;

WITH types AS (
  SELECT event_type_id, row_number() OVER (ORDER BY event_type_id) - 1 AS k,
         count(*) OVER () AS n
  FROM public.event_type
  WHERE active
    AND event_type_name_translations IN
        ('Illegal dumping', 'Air pollution', 'Water pollution',
         'Tree cutting', 'Noise pollution')
)
UPDATE public.event e
SET event_type = t.event_type_id
FROM types t
WHERE e.description = 'LOADTEST'
  AND (e.event_id % t.n) = t.k;

COMMIT;

-- Result: number of LOADTEST events per type
SELECT l.event_type_name AS type, count(*) AS events
FROM public.event e JOIN public.event_type l ON l.event_type_id = e.event_type
WHERE e.description = 'LOADTEST'
GROUP BY 1 ORDER BY 2 DESC;
