-- =====================================================================
-- Idempotent demo seed data for Hacettepe Beytepe Campus (GMT 458)
-- Enables immediate testing of Heatmap, Temporal Playback & Analytics Dashboard
-- =====================================================================

DO $$
DECLARE
  t_waste  int;
  t_green  int;
  t_water  int;
  t_noise  int;
  i        int;
  base_lat double precision;
  base_lng double precision;
  lat_val  double precision;
  lng_val  double precision;
  etype    int;
  agrees_n int;
  days_ago int;
  desc_txt text;
BEGIN
  -- Skip if events already exist
  IF EXISTS (SELECT 1 FROM public.event LIMIT 1) THEN
    RETURN;
  END IF;

  -- Insert public environmental event types if none exist
  IF NOT EXISTS (SELECT 1 FROM public.event_type LIMIT 1) THEN
    INSERT INTO public.event_type (event_type_name, event_type_name_translations, active, "public_", is_point)
    VALUES
      ('Atık / Çöp Birikimi', 'Waste / Littering', true, true, true),
      ('Yeşil Alan / Ağaç Bakımı', 'Green Area / Tree Care', true, true, true),
      ('Su Sızıntısı / Kirlilik', 'Water Leak / Pollution', true, true, true),
      ('Gürültü / Hava Kirliliği', 'Noise / Air Pollution', true, true, true);
  END IF;

  SELECT event_type_id INTO t_waste FROM public.event_type ORDER BY event_type_id ASC LIMIT 1;
  SELECT event_type_id INTO t_green FROM public.event_type ORDER BY event_type_id ASC OFFSET 1 LIMIT 1;
  SELECT event_type_id INTO t_water FROM public.event_type ORDER BY event_type_id ASC OFFSET 2 LIMIT 1;
  SELECT event_type_id INTO t_noise FROM public.event_type ORDER BY event_type_id ASC OFFSET 3 LIMIT 1;

  t_green := COALESCE(t_green, t_waste);
  t_water := COALESCE(t_water, t_waste);
  t_noise := COALESCE(t_noise, t_waste);

  -- Generate 60 clustered environmental events across 4 hotspots in Beytepe Campus
  FOR i IN 1..60 LOOP
    CASE (i % 4)
      WHEN 0 THEN
        -- Hotspot 1: Engineering Faculty / Geomatics area
        base_lat := 39.8658; base_lng := 32.7342;
        etype := t_waste;
        desc_txt := 'Kampüs yürüyüş yolu kenarında geri dönüşüm atık birikimi gözlemlendi.';
      WHEN 1 THEN
        -- Hotspot 2: Beytepe Lake / Green Valley
        base_lat := 39.8712; base_lng := 32.7368;
        etype := t_green;
        desc_txt := 'Yeşil alan ve ağaçlık bölgede bakım ihtiyacı tespit edildi.';
      WHEN 2 THEN
        -- Hotspot 3: Student Center / Library square
        base_lat := 39.8685; base_lng := 32.7315;
        etype := t_water;
        desc_txt := 'Çeşme/sulama hattında su sızıntısı bildirildi.';
      ELSE
        -- Hotspot 4: Main Entrance / Ring Road
        base_lat := 39.8738; base_lng := 32.7425;
        etype := t_noise;
        desc_txt := 'Yoğun saatlerde trafik kaynaklı gürültü ve emisyon artışı.';
    END CASE;

    -- Deterministic pseudo-random spread (~150m around each hotspot)
    lat_val  := base_lat + (((i * 37) % 100) - 50) * 0.000035;
    lng_val  := base_lng + (((i * 53) % 100) - 50) * 0.000045;
    agrees_n := (i * 7) % 14;
    days_ago := (i * 11) % 30;

    INSERT INTO public.event (
      latitude, longitude, event_type, description, geom,
      created_by_name, created_by_role_name, created_by_id,
      active, created_at, num_agrees
    )
    VALUES (
      lat_val,
      lng_val,
      etype,
      desc_txt,
      ST_SetSRID(ST_MakePoint(lng_val, lat_val), 4326),
      'demo_expert',
      'expert',
      1,
      true,
      NOW() - (days_ago || ' days')::interval - ((i % 24) || ' hours')::interval,
      agrees_n
    );
  END LOOP;
END $$;
