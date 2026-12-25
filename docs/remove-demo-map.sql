-- Only remove the batch tracked by the matching demo script. Stop on outside participation.
BEGIN;
LOCK TABLE public.event, public.agrees, public.users IN SHARE ROW EXCLUSIVE MODE;
DO $check$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.agrees a JOIN dide_map_demo.items e ON e.kind='event' AND e.id=a.event_id
    WHERE NOT EXISTS (SELECT FROM dide_map_demo.items v WHERE v.kind='vote' AND v.id=a.agree_id)
  ) OR EXISTS (
    SELECT 1 FROM public.event e JOIN dide_map_demo.items d ON d.kind='event' AND d.id=e.event_id
    WHERE d.label IS DISTINCT FROM e.description OR e.updated_by_id IS NOT NULL
  ) OR EXISTS (
    SELECT 1 FROM public.users u JOIN dide_map_demo.items d ON d.kind='user' AND d.id=u.id
    WHERE d.label IS DISTINCT FROM u.username OR u.email IS NOT NULL
  ) THEN RAISE EXCEPTION 'Demo records have external changes. Review before cleanup.'; END IF;
END $check$;
DELETE FROM public.agrees a USING dide_map_demo.items d WHERE d.kind='vote' AND d.id=a.agree_id;
DELETE FROM public.event e USING dide_map_demo.items d WHERE d.kind='event' AND d.id=e.event_id;
DELETE FROM public.users u USING dide_map_demo.items d WHERE d.kind='user' AND d.id=u.id;
DROP TABLE dide_map_demo.items;
DROP SCHEMA dide_map_demo;
COMMIT;
