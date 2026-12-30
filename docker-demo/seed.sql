-- One synthetic public observation for the live GeoJSON regression test.
BEGIN;
LOCK TABLE public.event_type, public.event IN SHARE ROW EXCLUSIVE MODE;

INSERT INTO public.event_type (event_type_name, event_type_name_translations, public_)
SELECT 'Beytepe test noktasi', 'Beytepe test point', true
WHERE NOT EXISTS (
    SELECT 1 FROM public.event_type
    WHERE event_type_name = 'Beytepe test noktasi' AND public_ AND active
);

INSERT INTO public.event (event_type, description, latitude, longitude, geom)
SELECT event_type_id, 'Beytepe GeoJSON regression point', 39.87009, 32.73185,
       ST_SetSRID(ST_MakePoint(32.73185, 39.87009), 4326)
FROM public.event_type
WHERE event_type_name = 'Beytepe test noktasi' AND public_ AND active
  AND NOT EXISTS (
      SELECT 1 FROM public.event
      WHERE description = 'Beytepe GeoJSON regression point'
  )
ORDER BY event_type_id
LIMIT 1;
COMMIT;
