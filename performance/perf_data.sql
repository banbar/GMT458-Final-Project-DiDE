-- SYNTHETIC load-test data: 5000 more events. Run only on a throw-away test database.
SELECT setseed(0.2027);
INSERT INTO public.event (latitude, longitude, event_type, description, geom,
                          created_by_name, created_by_role_name, created_at)
SELECT lat, lng, t.event_type_id, 'Synthetic load-test record ' || i,
       ST_SetSRID(ST_MakePoint(lng, lat), 4326), 'perf', 'user', now() - (i || ' minutes')::interval
FROM (SELECT i, 39.855 + random() * 0.022 AS lat, 32.722 + random() * 0.028 AS lng
        FROM generate_series(1, 5000) AS i) p
JOIN (SELECT event_type_id, row_number() OVER (ORDER BY event_type_id) AS n
        FROM public.event_type) t ON t.n = 1 + p.i % 3;
ANALYZE public.event;
