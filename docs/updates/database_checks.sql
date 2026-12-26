-- Registered users and verification status
SELECT
    id,
    username,
    role,
    email_verified,
    is_verified,
    two_factor_enabled
FROM public.users
ORDER BY id;

-- Available event types
SELECT *
FROM public.event_type
ORDER BY event_type_id;

-- Number of users by role
SELECT role, COUNT(*) AS user_count
FROM public.users
GROUP BY role;

-- Number of active event types
SELECT COUNT(*) AS active_event_types
FROM public.event_type
WHERE active = TRUE;