-- docs/initial_setup/5_demo_seed.sql
-- Idempotent Beytepe Campus (Hacettepe University) demo dataset for
-- testing OGC API - Features, PostGIS Vector Tiles (ST_AsMVT),
-- Offline-First PWA sync, and JMeter load benchmarks out of the box.

-- 1) Demo users (password for both: Demo1234!)
INSERT INTO public.users (username, password_hash, role, name, email, email_verified, is_verified, is_active, registration_date)
SELECT 'demo_expert', crypt('Demo1234!', gen_salt('bf', 10)), 'user', 'Demo Expert', 'demo_expert@hacettepe.edu.tr', true, true, true, now()
WHERE NOT EXISTS (SELECT 1 FROM public.users WHERE lower(username) = 'demo_expert');

-- 2) Public environmental event types
INSERT INTO public.event_type (event_type_name, event_type_name_translations, active, "public_", is_point, created_by_name, created_by_role_name)
SELECT v.name_tr, v.name_en, true, true, true, 'system', 'supervisor'
FROM (VALUES
  ('Atık / Çöp', 'Litter / Waste'),
  ('Gürültü Kirliliği', 'Noise Pollution'),
  ('Yeşil Alan Hasarı', 'Green Area Damage'),
  ('Su Sızıntısı / Kirliliği', 'Water Leak / Pollution'),
  ('Aydınlatma Arızası', 'Lighting Issue')
) AS v(name_tr, name_en)
WHERE NOT EXISTS (
  SELECT 1 FROM public.event_type et WHERE et.event_type_name = v.name_tr
);

-- 3) Sample Beytepe Campus environmental observations (only inserted when table is empty)
DO $$
DECLARE
  v_cnt integer;
  v_uid integer;
  v_t1 integer;
  v_t2 integer;
  v_t3 integer;
  v_t4 integer;
  v_t5 integer;
BEGIN
  SELECT COUNT(*) INTO v_cnt FROM public.event;
  IF v_cnt > 0 THEN
    RETURN;
  END IF;

  SELECT id INTO v_uid FROM public.users WHERE lower(username) = 'demo_expert' LIMIT 1;
  SELECT event_type_id INTO v_t1 FROM public.event_type WHERE event_type_name = 'Atık / Çöp' LIMIT 1;
  SELECT event_type_id INTO v_t2 FROM public.event_type WHERE event_type_name = 'Gürültü Kirliliği' LIMIT 1;
  SELECT event_type_id INTO v_t3 FROM public.event_type WHERE event_type_name = 'Yeşil Alan Hasarı' LIMIT 1;
  SELECT event_type_id INTO v_t4 FROM public.event_type WHERE event_type_name = 'Su Sızıntısı / Kirliliği' LIMIT 1;
  SELECT event_type_id INTO v_t5 FROM public.event_type WHERE event_type_name = 'Aydınlatma Arızası' LIMIT 1;

  INSERT INTO public.event (latitude, longitude, event_type, description, geom, created_by_name, created_by_role_name, created_by_id, active, photo_urls, video_urls, num_agrees, created_at)
  SELECT
    lat, lng, et, descr,
    ST_SetSRID(ST_MakePoint(lng, lat), 4326),
    'demo_expert', 'user', v_uid, true, '[]', '[]', agrees, now() - (idx || ' hours')::interval
  FROM (VALUES
    (1,  39.87009, 32.73185, v_t1, 'Geomatics Engineering entrance recycling bin overflow', 5),
    (2,  39.87120, 32.73310, v_t2, 'Construction machinery noise near Engineering Faculty', 3),
    (3,  39.86940, 32.73480, v_t3, 'Damaged sapling along Beytepe pedestrian walkway', 4),
    (4,  39.86850, 32.73240, v_t4, 'Irrigation pipe leak next to central lawn', 7),
    (5,  39.87210, 32.73590, v_t5, 'Streetlamp out along dormitory path', 2),
    (6,  39.87060, 32.73670, v_t1, 'Plastic bottles collected around bus stop', 6),
    (7,  39.86790, 32.73090, v_t3, 'Trampled grass shortcut near parking lot', 1),
    (8,  39.87305, 32.73415, v_t2, 'High traffic noise near main campus ring road', 4),
    (9,  39.86985, 32.73820, v_t4, 'Stormwater drain clogged with leaves', 5),
    (10, 39.86680, 32.73540, v_t5, 'Pathway lighting flickering near sports hall', 3),
    (11, 39.87175, 32.73110, v_t1, 'Paper waste beside library seating benches', 2),
    (12, 39.86895, 32.73710, v_t3, 'Broken wooden bench in campus forest edge', 4),
    (13, 39.87260, 32.73785, v_t1, 'Unattended packaging waste behind cafeteria', 6),
    (14, 39.86730, 32.73320, v_t4, 'Standing water puddle on pedestrian crossing', 3),
    (15, 39.87035, 32.72990, v_t2, 'Generator exhaust and noise near lab building', 5),
    (16, 39.87350, 32.73230, v_t5, 'Dark pedestrian underpass needing LED replacement', 8),
    (17, 39.86815, 32.73910, v_t1, 'Picnic area litter near Beytepe pond trail', 4),
    (18, 39.87145, 32.73895, v_t3, 'Dry pine branches fallen across jogging track', 2),
    (19, 39.86910, 32.73155, v_t4, 'Dripping outdoor water fountain valve', 3),
    (20, 39.87085, 32.73495, v_t1, 'Overflowing bin outside student center', 9)
  ) AS pts(idx, lat, lng, et, descr, agrees);
END $$;
