-- =========================================================
-- DiDe – performance indexes for the event table (GMT458 contribution)
-- Safe to run more than once. The application also creates these at startup.
-- =========================================================

-- Map view queries (/api/events_all?bbox=...) only read active events:
-- a partial GiST index keeps the index small and matches the query's WHERE clause.
CREATE INDEX IF NOT EXISTS event_active_geom_gix
  ON public.event USING GIST (geom)
  WHERE COALESCE(active, true) = true;

-- Distance queries (/api/nearby/records) use ST_DWithin(geom::geography, ...).
-- A geometry index cannot serve a geography expression, so the expression is indexed.
CREATE INDEX IF NOT EXISTS event_geog_gix
  ON public.event USING GIST ((geom::geography));

-- Joins and filters by event type and by owner
CREATE INDEX IF NOT EXISTS event_event_type_idx    ON public.event (event_type);
CREATE INDEX IF NOT EXISTS event_created_by_id_idx ON public.event (created_by_id);

-- Date filter of the map (?days=N): only events of the last N days
CREATE INDEX IF NOT EXISTS event_created_at_idx    ON public.event (created_at);

ANALYZE public.event;
