BEGIN;

INSERT INTO public.event_type (
    event_type_name,
    event_type_name_translations,
    active, public_, is_point,
    is_line, is_polygon, time_dependent
)
VALUES
('Çevre Kirliliği', 'Environmental Pollution', true, true, true, false, false, false),
('Yol Hasarı', 'Road Damage', true, true, true, false, false, false),
('Aydınlatma Arızası', 'Lighting Failure', true, true, true, false, false, false),
('Yeşil Alan Sorunu', 'Green Area Issue', true, true, true, false, false, false),
('Su Sızıntısı', 'Water Leakage', true, true, true, false, false, false);

WITH points AS (
    SELECT
        row_number() OVER (ORDER BY d.path) AS n,
        d.geom
    FROM ST_Dump(
        ST_GeneratePoints(
            ST_MakeEnvelope(
                32.729, 39.864,
                32.740, 39.877,
                4326
            ), 100, 42
        )
    ) AS d
),
types AS (
    SELECT array_agg(event_type_id ORDER BY event_type_id) AS ids
    FROM public.event_type
)
INSERT INTO public.event (
    latitude, longitude, geom,
    event_type, description, active,
    created_at, created_by_role_name
)
SELECT
    ST_Y(geom),
    ST_X(geom),
    geom,
    ids[((n-1)%5+1)::integer],
    'TEST-DIDE-' || n,
    true,
    ((DATE '2026-12-01' + ((n-1)%27)::integer)::timestamp
        AT TIME ZONE 'Europe/Istanbul'),
    'supervisor'
FROM points CROSS JOIN types;

COMMIT;