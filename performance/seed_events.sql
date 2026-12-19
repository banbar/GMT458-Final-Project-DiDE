-- =========================================================
-- DiDE – synthetic events for load testing (GMT458 performance study)
-- Usage (Docker):
--   docker exec -i dide-db psql -U postgres -d dide_db -v n=50000 < performance/seed_events.sql
-- Inserts :n random point events inside Ankara (lon 32.50–33.00, lat 39.80–40.10).
-- All synthetic rows are marked with description 'LOADTEST' so they can be removed with:
--   DELETE FROM public.event WHERE description = 'LOADTEST';
-- =========================================================
\set ON_ERROR_STOP on
\if :{?n}
\else
  \set n 50000
\endif

-- One public event type for the synthetic data (created once)
INSERT INTO public.event_type (event_type_name, event_type_name_translations, active, "public_",
                               created_by_name, created_by_role_name)
SELECT 'Yük testi', 'Load test', true, true, 'loadtest', 'supervisor'
WHERE NOT EXISTS (SELECT 1 FROM public.event_type WHERE event_type_name = 'Yük testi');

-- Fixed random seed → every run produces the same point pattern (repeatable experiments)
SELECT setseed(0.458);

INSERT INTO public.event (latitude, longitude, event_type, description, geom,
                          created_by_name, created_by_role_name, created_at, active)
SELECT p.lat, p.lon,
       (SELECT event_type_id FROM public.event_type WHERE event_type_name = 'Yük testi' LIMIT 1),
       'LOADTEST',
       ST_SetSRID(ST_MakePoint(p.lon, p.lat), 4326),
       'loadtest', 'user',
       now() - (random() * interval '365 days'),
       true
FROM (
  SELECT 32.50 + random() * 0.50 AS lon,
         39.80 + random() * 0.30 AS lat
  FROM generate_series(1, :n)
) p;

ANALYZE public.event;

SELECT count(*) AS loadtest_events FROM public.event WHERE description = 'LOADTEST';
