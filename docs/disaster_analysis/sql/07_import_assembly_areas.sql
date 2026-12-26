
BEGIN;

-- Add wheelchair accessibility attribute
ALTER TABLE disaster.assembly_areas
ADD COLUMN IF NOT EXISTS wheelchair VARCHAR(30);

-- Prevent duplicate source records
CREATE UNIQUE INDEX IF NOT EXISTS idx_assembly_source_id
ON disaster.assembly_areas (source, source_id);

-- Temporary staging table
CREATE TEMP TABLE assembly_staging (
    area_name TEXT,
    district TEXT,
    address TEXT,
    capacity INTEGER,
    area_m2 NUMERIC,
    source TEXT,
    source_id TEXT,
    wheelchair TEXT,
    latitude DOUBLE PRECISION,
    longitude DOUBLE PRECISION
);

-- Import CSV data
\copy assembly_staging FROM '/tmp/ankara_assembly_areas.csv' WITH (FORMAT CSV, HEADER TRUE, ENCODING 'UTF8');

-- Transfer records to PostGIS
INSERT INTO disaster.assembly_areas (
    area_name,
    district,
    address,
    capacity,
    area_m2,
    source,
    source_id,
    wheelchair,
    geom
)
SELECT
    area_name,
    district,
    address,
    capacity,
    area_m2,
    source,
    source_id,
    wheelchair,
    ST_SetSRID(
        ST_MakePoint(longitude, latitude),
        4326
    )
FROM assembly_staging
ON CONFLICT (source, source_id)
DO UPDATE SET
    area_name = EXCLUDED.area_name,
    district = EXCLUDED.district,
    address = EXCLUDED.address,
    capacity = EXCLUDED.capacity,
    area_m2 = EXCLUDED.area_m2,
    wheelchair = EXCLUDED.wheelchair,
    geom = EXCLUDED.geom;

COMMIT;

ANALYZE disaster.assembly_areas;
