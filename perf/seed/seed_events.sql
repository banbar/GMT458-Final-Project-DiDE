-- =========================================================
-- Load-test data for DiDE (GMT 458 final, events feed study)
-- Usage:  psql -d dide_db -v n=10000 -f perf/seed/seed_events.sql
--         add -v area=campus to keep the points on the Beytepe campus (nicer demo map);
--         by default they are spread over the whole case-study boundary.
-- Creates 5 event types (3 public, 2 restricted), 8 test experts (password Expert123.) and
-- :n random events inside the case-study boundary. Safe to re-run:
-- previously seeded rows (description LIKE 'seed:%') are replaced.
-- =========================================================
\set ON_ERROR_STOP on
\if :{?n}
\else
  \set n 10000
\endif
\if :{?area}
\else
  \set area all
\endif

BEGIN;

INSERT INTO public.event_type (event_type_name, event_type_name_translations, "public_", active, created_by_name, created_by_role_name)
SELECT v.name, v.en, v.pub, true, 'seed', 'supervisor'
FROM (VALUES
  ('Çukur',               'Pothole',              true),
  ('Arızalı aydınlatma',  'Broken streetlight',   true),
  ('Çöp birikintisi',     'Litter',               true),
  ('Yangın riski',        'Fire hazard',          false),
  ('Güvenlik olayı',      'Security incident',    false)
) AS v(name, en, pub)
WHERE NOT EXISTS (SELECT 1 FROM public.event_type t WHERE t.event_type_name = v.name);

INSERT INTO public.users (username, password_hash, role, email, email_verified, is_verified, is_active, registration_date)
SELECT 'expert' || g, crypt('Expert123.', gen_salt('bf', 10)), 'user', 'expert' || g || '@example.org', true, true, true, now()
FROM generate_series(1, 8) g
WHERE NOT EXISTS (SELECT 1 FROM public.users u WHERE u.username = 'expert' || g);

DELETE FROM public.event WHERE description LIKE 'seed:%';

-- Random points inside the boundary polygon if the app has loaded it (optionally clipped to
-- the Hacettepe Beytepe campus), otherwise inside the campus bounding box.
CREATE TEMP TABLE _area AS
WITH b AS (
  SELECT COALESCE(
    (SELECT ST_Union(geom) FROM public.dide_boundary WHERE to_regclass('public.dide_boundary') IS NOT NULL),
    ST_MakeEnvelope(32.722, 39.858, 32.752, 39.878, 4326)) AS g
)
SELECT CASE
         WHEN :'area' = 'campus' THEN ST_Intersection(b.g, ST_MakeEnvelope(32.722, 39.858, 32.752, 39.878, 4326))
         ELSE b.g
       END AS g
FROM b;

WITH pts AS (
  SELECT (ST_Dump(ST_GeneratePoints((SELECT g FROM _area), :n))).geom AS geom
), types AS (
  SELECT array_agg(event_type_id ORDER BY event_type_id) AS ids
  FROM public.event_type WHERE created_by_name = 'seed'
), experts AS (
  SELECT array_agg(id ORDER BY id) AS ids, array_agg(username ORDER BY id) AS names
  FROM public.users WHERE username LIKE 'expert%'
), rows AS (
  SELECT p.geom, row_number() OVER () AS i FROM pts p
)
INSERT INTO public.event (latitude, longitude, geom, event_type, description,
                          created_by_id, created_by_name, created_by_role_name, created_at, num_agrees)
SELECT ST_Y(r.geom), ST_X(r.geom), r.geom,
       t.ids[1 + (r.i % array_length(t.ids, 1))],
       'seed: synthetic report #' || r.i,
       e.ids[1 + (r.i % array_length(e.ids, 1))],
       e.names[1 + (r.i % array_length(e.names, 1))],
       'user',
       now() - (random() * interval '90 days'),
       0
FROM rows r, types t, experts e;

COMMIT;
-- Reclaim the rows deleted above, so a smaller dataset after a larger one is not
-- measured on a bloated table.
VACUUM (ANALYZE) public.event;

SELECT count(*) AS seeded_events,
       count(*) FILTER (WHERE t."public_") AS public_events
FROM public.event e JOIN public.event_type t ON t.event_type_id = e.event_type
WHERE e.description LIKE 'seed:%';
