-- SYNTHETIC demo data for local Docker tests. These are not real observations.
-- No user accounts are created here.
INSERT INTO public.event_type (event_type_name, event_type_name_translations, "public_", is_point)
VALUES ('Çöp birikintisi (demo)', 'Waste pile (demo)', true, true),
       ('Bozuk kaldırım (demo)', 'Damaged pavement (demo)', true, true),
       ('Su kaçağı (demo)', 'Water leak (demo)', true, true);

SELECT setseed(0.458);
INSERT INTO public.event (latitude, longitude, event_type, description, geom,
                          created_by_name, created_by_role_name, created_at)
SELECT lat, lng, t.event_type_id, 'Synthetic demo record ' || i,
       ST_SetSRID(ST_MakePoint(lng, lat), 4326), 'demo', 'user', now() - (i || ' hours')::interval
FROM (SELECT i, 39.855 + random() * 0.022 AS lat, 32.722 + random() * 0.028 AS lng
        FROM generate_series(1, 60) AS i) p
JOIN (SELECT event_type_id, row_number() OVER (ORDER BY event_type_id) AS n
        FROM public.event_type) t ON t.n = 1 + p.i % 3;
