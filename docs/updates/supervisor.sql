INSERT INTO public.users (
    username,
    password_hash,
    role,
    name,
    email,
    email_verified,
    is_verified,
    is_active,
    two_factor_secret,
    two_factor_enabled
)
VALUES (
    'SUPERVISOR_USERNAME',
    crypt('SUPERVISOR_PASSWORD', gen_salt('bf', 10)),
    'supervisor',
    'SUPERVISOR_NAME',
    'SUPERVISOR_EMAIL',
    TRUE,
    TRUE,
    TRUE,
    'BASE32_SECRET',
    TRUE
);