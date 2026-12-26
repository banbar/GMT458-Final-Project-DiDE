
BEGIN;

-- Prevent duplicate source records
CREATE UNIQUE INDEX IF NOT EXISTS idx_earthquake_source_id
ON disaster.earthquake_events (source, source_id);

-- Temporary staging table
CREATE TEMP TABLE earthquake_staging (
    source_id TEXT,
    event_time TIMESTAMPTZ,
    latitude DOUBLE PRECISION,
    longitude DOUBLE PRECISION,
    depth_km NUMERIC,
    magnitude NUMERIC,
    magnitude_type TEXT,
    location_name TEXT,
    source TEXT
);

-- Import cleaned CSV
\copy earthquake_staging FROM '/tmp/ankara_earthquakes_clean.csv' WITH (FORMAT CSV, HEADER TRUE, ENCODING 'UTF8');

-- Transfer records to spatial table
INSERT INTO disaster.earthquake_events (
    event_time,
    magnitude,
    magnitude_type,
    depth_km,
    location_name,
    source,
    source_id,
    geom
)
SELECT
    event_time,
    magnitude,
    magnitude_type,
    depth_km,
    location_name,
    source,
    source_id,
    ST_SetSRID(
        ST_MakePoint(longitude, latitude),
        4326
    )
FROM earthquake_staging
ON CONFLICT (source, source_id)
DO UPDATE SET
    event_time = EXCLUDED.event_time,
    magnitude = EXCLUDED.magnitude,
    magnitude_type = EXCLUDED.magnitude_type,
    depth_km = EXCLUDED.depth_km,
    location_name = EXCLUDED.location_name,
    geom = EXCLUDED.geom;

COMMIT;

ANALYZE disaster.earthquake_events;
