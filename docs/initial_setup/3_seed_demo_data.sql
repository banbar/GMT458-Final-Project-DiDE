-- =========================================================
-- DiDe-GreenScale (v2): Multi-Ecosystem & Positive Examples Seed
-- Centered on Hacettepe Beytepe & Ankara (TR)
-- =========================================================

-- 1) 5 Everyday Ecosystem Categories + Positive Observations ("İyi İzler")
INSERT INTO public.event_type (event_type_name, event_type_name_translations, active, "public_", is_point)
SELECT v.name_tr, v.name_en, true, true, true
FROM (VALUES
  ('Su & Akıntı İzi', 'Water & Runoff Trace'),
  ('Yeşil & Canlı Alan', 'Green & Living Space'),
  ('Sokak & Toprak Temizliği', 'Street & Soil Cleanliness'),
  ('Temiz Hava & Koku', 'Clean Air & Odor'),
  ('Gölge & Serin Kent', 'Shade & Cool City'),
  ('İyi İz (Doğa Dostu Örnek)', 'Positive Eco-Trace')
) AS v(name_tr, name_en)
WHERE NOT EXISTS (
  SELECT 1 FROM public.event_type et WHERE et.event_type_name = v.name_tr
);

-- 2) Seed 1,500 realistic observations with varied spatial density
--    so the Hexagonal Multiplier Grid displays clear 1x (Red/Dense),
--    2x (Yellow/Medium), and 3x (Light-Green/Under-mapped) exploration zones.
DO $$
DECLARE
  existing_cnt integer;
  type_ids integer[];
  pos_type_id integer;
  i integer;
  zone_roll double precision;
  base_lat double precision;
  base_lng double precision;
  spread double precision;
  lat double precision;
  lng double precision;
  chosen_type integer;
  desc_text text;
  agrees_val integer;
  days_ago integer;
BEGIN
  SELECT COUNT(*) INTO existing_cnt FROM public.event;
  IF existing_cnt >= 100 THEN
    RETURN;
  END IF;

  SELECT event_type_id INTO pos_type_id
  FROM public.event_type
  WHERE event_type_name = 'İyi İz (Doğa Dostu Örnek)'
  LIMIT 1;

  SELECT ARRAY_AGG(event_type_id ORDER BY event_type_id)
  INTO type_ids
  FROM public.event_type
  WHERE active = true AND "public_" = true AND event_type_name <> 'İyi İz (Doğa Dostu Örnek)';

  FOR i IN 1..1500 LOOP
    zone_roll := random();
    IF zone_roll < 0.45 THEN
      -- Dense Red Zone (1x): Hacettepe Beytepe core
      base_lat := 39.8656; base_lng := 32.7339; spread := 0.012;
    ELSIF zone_roll < 0.72 THEN
      -- Dense/Medium Zone: Kizilay / Cankaya
      base_lat := 39.9150; base_lng := 32.8450; spread := 0.018;
    ELSIF zone_roll < 0.88 THEN
      -- Medium Yellow Zone (2x): ODTU / Eskisehir Yolu
      base_lat := 39.8920; base_lng := 32.7820; spread := 0.022;
    ELSE
      -- Sparse Light-Green Zone (3x): Outer Beytepe / Eymir / Incek
      base_lat := 39.8450; base_lng := 32.7750; spread := 0.055;
    END IF;

    lat := base_lat + ((random() - 0.5) * spread);
    lng := base_lng + ((random() - 0.5) * spread * 1.25);
    agrees_val := floor(random() * 10)::int;
    days_ago := floor(random() * 30)::int;

    IF (i % 6 = 0) AND pos_type_id IS NOT NULL THEN
      chosen_type := pos_type_id;
      CASE (i % 4)
        WHEN 0 THEN desc_text := 'İyi İz: Bakımlı kedi evi ve mama noktası';
        WHEN 1 THEN desc_text := 'İyi İz: Ağaçlarda kuş yuvaları yerleştirilmiş';
        WHEN 2 THEN desc_text := 'İyi İz: Temiz ve bakımlı ortak park alanı';
        ELSE desc_text := 'İyi İz: 800 m kesintisiz temiz yürüyüş yolu';
      END CASE;
    ELSE
      chosen_type := type_ids[1 + (i % array_length(type_ids, 1))];
      desc_text := 'DiDe-Eco saha gözlemi #' || i;
    END IF;

    INSERT INTO public.event (
      latitude, longitude, event_type, description, geom,
      created_by_name, created_by_role_name, active,
      created_at, num_agrees
    ) VALUES (
      lat,
      lng,
      chosen_type,
      desc_text,
      ST_SetSRID(ST_MakePoint(lng, lat), 4326),
      'eco_observer_' || (1 + (i % 20)),
      'expert',
      true,
      NOW() - (days_ago || ' days')::interval,
      agrees_val
    );
  END LOOP;
END $$;

ANALYZE public.event;
ANALYZE public.event_type;
