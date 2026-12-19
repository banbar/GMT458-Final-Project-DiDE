-- Effect of the spatial indexes on DiDE's map queries
-- =====================================================
-- Runs the same queries three times:
--   1. with the new indexes (this contribution)
--   2. with only the index the original DiDE creates (event_geom_gix)
--   3. without any spatial index on event
-- Indexes are dropped inside a transaction that is rolled back at the end,
-- so the database is NOT changed. Each query runs 7 times; the median
-- execution time reported by EXPLAIN ANALYZE is shown.
--
-- Usage (Docker, 50,000 events loaded with seed_events.sql):
--   docker exec -i dide-db psql -U postgres -d dide_db < performance/index_benchmark.sql

\pset footer off

CREATE OR REPLACE FUNCTION pg_temp.bench(label text, q text, runs int DEFAULT 7)
RETURNS TABLE(query text, scan_on_event text, median_ms numeric, rows_returned bigint)
LANGUAGE plpgsql AS $$
DECLARE
  plan jsonb;
  times numeric[] := '{}';
  node text;
BEGIN
  EXECUTE q;                                   -- warm-up (fills the cache)
  FOR i IN 1..runs LOOP
    EXECUTE 'EXPLAIN (ANALYZE, FORMAT JSON) ' || q INTO plan;
    times := times || (plan->0->>'Execution Time')::numeric;
  END LOOP;
  -- scan node(s) that read the event table, e.g. "Bitmap Index Scan (event_active_geom_gix)" or "Seq Scan"
  SELECT string_agg(DISTINCT n->>'Node Type' || COALESCE(' (' || (n->>'Index Name') || ')', ''), ', ')
    INTO node
    FROM jsonb_path_query(plan, 'strict $.**') n
   WHERE jsonb_typeof(n) = 'object'
     AND (n->>'Relation Name' = 'event'
          OR (n->>'Index Name') LIKE 'event%');
  query := label;
  scan_on_event := node;
  median_ms := round((SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY t) FROM unnest(times) t)::numeric, 2);
  rows_returned := (plan->0->'Plan'->>'Actual Rows')::bigint;
  RETURN NEXT;
END $$;

CREATE OR REPLACE FUNCTION pg_temp.bench_all(state text)
RETURNS TABLE(index_state text, query text, scan_on_event text, median_ms numeric, rows_returned bigint)
LANGUAGE sql AS $$
  SELECT state, b.* FROM pg_temp.bench(
    'Q1 map, street view (bbox)',
    $q$SELECT o.event_id, o.latitude, o.longitude
         FROM event o LEFT JOIN event_type l ON l.event_type_id = o.event_type
        WHERE COALESCE(o.active, true) = true
          AND o.geom && ST_MakeEnvelope(32.70, 39.95, 32.78, 39.99, 4326)$q$) b
  UNION ALL
  SELECT state, b.* FROM pg_temp.bench(
    'Q2 nearby records, 100 m (ST_DWithin geography)',
    $q$SELECT o.event_id
         FROM event o LEFT JOIN event_type l ON l.event_type_id = o.event_type
        WHERE COALESCE(o.active, true) = true AND o.geom IS NOT NULL
          AND ST_DWithin(o.geom::geography, ST_SetSRID(ST_MakePoint(32.74, 39.97), 4326)::geography, 100)
        ORDER BY o.created_at DESC LIMIT 200$q$) b
  UNION ALL
  SELECT state, b.* FROM pg_temp.bench(
    'Q3 city view, grid clusters (ST_SnapToGrid)',
    $q$SELECT count(*), avg(ST_X(o.geom)), avg(ST_Y(o.geom))
         FROM event o LEFT JOIN event_type l ON l.event_type_id = o.event_type
        WHERE COALESCE(o.active, true) = true
          AND o.geom && ST_MakeEnvelope(32.50, 39.80, 33.00, 40.10, 4326)
        GROUP BY ST_SnapToGrid(o.geom, 0.03125, 0.01875)$q$) b
  UNION ALL
  SELECT state, b.* FROM pg_temp.bench(
    'Q4 city view, date filter: last 30 days (?days=30)',
    $q$SELECT count(*), avg(ST_X(o.geom)), avg(ST_Y(o.geom))
         FROM event o LEFT JOIN event_type l ON l.event_type_id = o.event_type
        WHERE COALESCE(o.active, true) = true
          AND o.geom && ST_MakeEnvelope(32.50, 39.80, 33.00, 40.10, 4326)
          AND o.created_at >= now() - make_interval(days => 30)
        GROUP BY ST_SnapToGrid(o.geom, 0.03125, 0.01875)$q$) b
$$;

SELECT count(*) AS events_in_table FROM event;

BEGIN;

SELECT * FROM pg_temp.bench_all('1 new indexes');

DROP INDEX IF EXISTS event_active_geom_gix, event_geog_gix, event_event_type_idx, event_created_by_id_idx, event_created_at_idx;
SELECT * FROM pg_temp.bench_all('2 original DiDE');

DROP INDEX IF EXISTS event_geom_gix;
SELECT * FROM pg_temp.bench_all('3 no spatial index');

ROLLBACK;   -- all indexes are back
