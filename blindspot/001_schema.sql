-- Additive migration: leaves DiDE events and existing aggregation layers untouched.
BEGIN;
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE TABLE IF NOT EXISTS blindspot_cells (
 id text PRIMARY KEY,
 geom geometry(Polygon,4326) NOT NULL
);
INSERT INTO blindspot_cells(id,geom)
SELECT 'B-'||x||'-'||y, ST_MakeEnvelope(
  32.724+x*0.003,39.858+y*0.00225,32.724+(x+1)*0.003,39.858+(y+1)*0.00225,4326)
FROM generate_series(0,7) x CROSS JOIN generate_series(0,7) y
ON CONFLICT(id) DO NOTHING;
CREATE TABLE IF NOT EXISTS blindspot_observations (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 cell_id text NOT NULL REFERENCES blindspot_cells(id),
 topic text NOT NULL CHECK(topic IN ('litter','lighting','accessibility')),
 outcome text NOT NULL CHECK(outcome IN ('not_seen','issue')),
 note text NOT NULL CHECK(length(btrim(note)) BETWEEN 5 AND 1000),
 observed_at timestamptz NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 created_by integer NOT NULL REFERENCES public.users(id),
 geom geometry(Point,4326) NOT NULL,
 CHECK(observed_at <= created_at),
 CHECK(observed_at >= created_at - interval '366 days')
);
CREATE INDEX IF NOT EXISTS blindspot_cells_geom_idx ON blindspot_cells USING gist(geom);
CREATE INDEX IF NOT EXISTS blindspot_observations_geom_idx ON blindspot_observations USING gist(geom);
CREATE INDEX IF NOT EXISTS blindspot_observations_lookup_idx ON blindspot_observations(topic,cell_id,observed_at DESC);
CREATE OR REPLACE FUNCTION blindspot_check_point() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM blindspot_cells c WHERE c.id=NEW.cell_id AND ST_Covers(c.geom,NEW.geom)) THEN
  RAISE EXCEPTION 'BlindSpot point must be inside its selected cell';
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS blindspot_point_guard ON blindspot_observations;
CREATE TRIGGER blindspot_point_guard BEFORE INSERT OR UPDATE ON blindspot_observations
FOR EACH ROW EXECUTE FUNCTION blindspot_check_point();
COMMIT;
