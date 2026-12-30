-- =========================================================
-- DiDe-GreenScale (v2): PostGIS GiST Spatial Indexing
-- =========================================================
-- Backfills geom from latitude/longitude if missing and creates
-- a PostGIS GiST spatial index on public.event(geom) to accelerate
-- Avatar Exploration Circle (ST_DWithin), 100m Duplicate Warning,
-- and Hexagonal Multiplier Grid queries.

UPDATE public.event
SET geom = ST_SetSRID(ST_MakePoint(longitude, latitude), 4326)
WHERE geom IS NULL AND latitude IS NOT NULL AND longitude IS NOT NULL;

-- 1) PostGIS GiST Spatial Indexes (Geometry BBOX + Geography ST_DWithin)
CREATE INDEX IF NOT EXISTS idx_event_geom_gist
  ON public.event USING GIST (geom);

CREATE INDEX IF NOT EXISTS idx_event_geog_gist
  ON public.event USING GIST ((geom::geography));

-- 2) Composite partial index for active public events
CREATE INDEX IF NOT EXISTS idx_event_active_type_id
  ON public.event (active, event_type, event_id DESC)
  WHERE active = true;

ANALYZE public.event;
ANALYZE public.event_type;
