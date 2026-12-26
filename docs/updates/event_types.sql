INSERT INTO public.event_type (
    event_type_name,
    event_type_name_translations,
    active,
    public_,
    created_by_name,
    created_by_role_name,
    created_by_id,
    is_point,
    is_line,
    is_polygon,
    time_dependent
)
SELECT
    v.name_tr,
    v.name_en,
    TRUE,
    TRUE,
    u.username,
    u.role,
    u.id,
    TRUE,
    FALSE,
    FALSE,
    FALSE
FROM (
    VALUES
        ('Çöp Kutusu', 'Trash Bin'),
        ('Geri Dönüşüm Kutusu', 'Recycling Bin'),
        ('Çöp Yığını', 'Waste Pile'),
        ('Bozuk Kaldırım', 'Damaged Sidewalk'),
        ('Kedi Evi', 'Cat Shelter')
) AS v(name_tr, name_en)
CROSS JOIN (
    SELECT id, username, role
    FROM public.users
    WHERE role = 'supervisor'
    ORDER BY id
    LIMIT 1
) AS u
ON CONFLICT (event_type_name) DO NOTHING;