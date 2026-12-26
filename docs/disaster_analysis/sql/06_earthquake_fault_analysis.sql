
BEGIN;

CREATE OR REPLACE VIEW disaster.earthquake_fault_analysis AS
SELECT
    e.id AS earthquake_id,
    e.source_id AS earthquake_source_id,
    e.event_time,
    e.magnitude,
    e.depth_km,
    e.location_name,
    f.id AS fault_id,
    f.source_id AS fault_source_id,
    f.fault_name,
    f.fault_type,
    ROUND(
        (f.distance_m / 1000)::numeric,
        3
    ) AS fault_distance_km,
    CASE
        WHEN f.distance_m <= 5000 THEN '0-5 km'
        WHEN f.distance_m <= 10000 THEN '5-10 km'
        WHEN f.distance_m <= 25000 THEN '10-25 km'
        WHEN f.distance_m <= 50000 THEN '25-50 km'
        ELSE '50+ km'
    END AS distance_class,
    e.geom
FROM disaster.earthquake_events e
CROSS JOIN LATERAL (
    SELECT
        fl.id,
        fl.source_id,
        fl.fault_name,
        fl.fault_type,
        ST_Distance(
            e.geom::geography,
            fl.geom::geography
        ) AS distance_m
    FROM disaster.fault_lines_clean fl
    ORDER BY distance_m, fl.id
    LIMIT 1
) f;

COMMIT;
