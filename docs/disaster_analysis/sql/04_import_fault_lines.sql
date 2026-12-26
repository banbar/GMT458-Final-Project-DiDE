
BEGIN;

-- Add fault length attribute
ALTER TABLE disaster.fault_lines
ADD COLUMN IF NOT EXISTS length_km NUMERIC(12,3);

-- Prevent duplicate source IDs
CREATE UNIQUE INDEX IF NOT EXISTS idx_fault_source_id
ON disaster.fault_lines (source, source_id);

-- Temporary staging table
CREATE TEMP TABLE fault_staging (
    fault_name TEXT,
    fault_type TEXT,
    source TEXT,
    source_id TEXT,
    length_km NUMERIC,
    wkt TEXT
);

-- Import processed CSV
\copy fault_staging FROM '/tmp/ankara_fault_lines.csv' WITH (FORMAT CSV, HEADER TRUE, ENCODING 'UTF8');

-- Transfer records to PostGIS
INSERT INTO disaster.fault_lines (
    fault_name,
    fault_type,
    source,
    source_id,
    length_km,
    geom
)
SELECT
    fault_name,
    fault_type,
    source,
    source_id,
    length_km,
    ST_Multi(
        ST_GeomFromText(wkt, 4326)
    )
FROM fault_staging
ON CONFLICT (source, source_id)
DO UPDATE SET
    fault_name = EXCLUDED.fault_name,
    fault_type = EXCLUDED.fault_type,
    length_km = EXCLUDED.length_km,
    geom = EXCLUDED.geom;

COMMIT;

ANALYZE disaster.fault_lines;
