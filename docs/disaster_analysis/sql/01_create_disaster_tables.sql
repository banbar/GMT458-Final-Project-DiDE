
BEGIN;

CREATE SCHEMA IF NOT EXISTS disaster;

-- 1. Active fault lines
CREATE TABLE IF NOT EXISTS disaster.fault_lines (
    id BIGSERIAL PRIMARY KEY,
    fault_name VARCHAR(200),
    fault_type VARCHAR(100),
    source TEXT NOT NULL,
    source_id TEXT,
    geom GEOMETRY(MultiLineString, 4326) NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    CHECK (ST_IsValid(geom) AND NOT ST_IsEmpty(geom))
);

-- 2. Historical earthquake records
CREATE TABLE IF NOT EXISTS disaster.earthquake_events (
    id BIGSERIAL PRIMARY KEY,
    event_time TIMESTAMPTZ NOT NULL,
    magnitude NUMERIC(4,2),
    magnitude_type VARCHAR(20),
    depth_km NUMERIC(8,2),
    location_name VARCHAR(250),
    source TEXT NOT NULL,
    source_id TEXT,
    geom GEOMETRY(Point, 4326) NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    CHECK (ST_IsValid(geom) AND NOT ST_IsEmpty(geom))
);

-- 3. Emergency assembly areas
CREATE TABLE IF NOT EXISTS disaster.assembly_areas (
    id BIGSERIAL PRIMARY KEY,
    area_name VARCHAR(250) NOT NULL,
    district VARCHAR(100),
    address TEXT,
    capacity INTEGER CHECK (capacity >= 0),
    area_m2 NUMERIC(14,2) CHECK (area_m2 >= 0),
    source TEXT NOT NULL,
    source_id TEXT,
    geom GEOMETRY(Point, 4326) NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    CHECK (ST_IsValid(geom) AND NOT ST_IsEmpty(geom))
);

-- 4. Hazard zones
CREATE TABLE IF NOT EXISTS disaster.hazard_zones (
    id BIGSERIAL PRIMARY KEY,
    hazard_type VARCHAR(100) NOT NULL,
    hazard_level VARCHAR(50),
    description TEXT,
    source TEXT NOT NULL,
    source_id TEXT,
    geom GEOMETRY(MultiPolygon, 4326) NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    CHECK (ST_IsValid(geom) AND NOT ST_IsEmpty(geom))
);

-- Spatial indexes
CREATE INDEX IF NOT EXISTS idx_fault_lines_geom
ON disaster.fault_lines USING GIST (geom);

CREATE INDEX IF NOT EXISTS idx_earthquake_events_geom
ON disaster.earthquake_events USING GIST (geom);

CREATE INDEX IF NOT EXISTS idx_assembly_areas_geom
ON disaster.assembly_areas USING GIST (geom);

CREATE INDEX IF NOT EXISTS idx_hazard_zones_geom
ON disaster.hazard_zones USING GIST (geom);

-- Temporal index
CREATE INDEX IF NOT EXISTS idx_earthquake_event_time
ON disaster.earthquake_events (event_time);

COMMIT;
