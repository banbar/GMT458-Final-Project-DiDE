SELECT
    id,
    username,
    role,
    email_verified,
    is_verified,
    two_factor_enabled
FROM public.users
ORDER BY id;