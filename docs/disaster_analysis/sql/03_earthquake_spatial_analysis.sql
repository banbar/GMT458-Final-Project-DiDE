SELECT
    source_id,
    location_name,
    event_time,
    magnitude,
    depth_km,
    ROUND(
        (
            ST_Distance(
                geom::geography,
                ST_SetSRID(
                    ST_MakePoint(32.8597, 39.9334),
                    4326
                )::geography
            ) / 1000
        )::numeric, 2
    ) AS distance_km
FROM disaster.earthquake_events
ORDER BY distance_km
LIMIT 10;
        WITH distances AS (
    SELECT
        magnitude,
        ST_Distance(
            geom::geography,
            ST_SetSRID(
                ST_MakePoint(32.8597, 39.9334),
                4326
            )::geography
        ) / 1000 AS distance_km
    FROM disaster.earthquake_events
),
classified AS (
    SELECT
        magnitude,
        CASE
            WHEN distance_km <= 50 THEN '0-50 km'
            WHEN distance_km <= 100 THEN '50-100 km'
            WHEN distance_km <= 200 THEN '100-200 km'
            ELSE '200+ km'
        END AS distance_zone
    FROM distances
)
SELECT
    distance_zone,
    COUNT(*) AS earthquake_count,
    ROUND(AVG(magnitude), 2) AS avg_magnitude,
    MAX(magnitude) AS max_magnitude
FROM classified
GROUP BY distance_zone
ORDER BY MIN(
    CASE distance_zone
        WHEN '0-50 km' THEN 1
        WHEN '50-100 km' THEN 2
        WHEN '100-200 km' THEN 3
        ELSE 4
    END
);
WITH classified AS (
    SELECT
        CASE
            WHEN magnitude < 3 THEN '2.5-2.9'
            WHEN magnitude < 4 THEN '3.0-3.9'
            WHEN magnitude < 5 THEN '4.0-4.9'
            WHEN magnitude < 6 THEN '5.0-5.9'
            ELSE '6.0+'
        END AS magnitude_class
    FROM disaster.earthquake_events
)
SELECT
    magnitude_class,
    COUNT(*) AS earthquake_count,
    ROUND(
        100.0 * COUNT(*) / SUM(COUNT(*)) OVER (),
        2
    ) AS percentage
FROM classified
GROUP BY magnitude_class
ORDER BY magnitude_class;