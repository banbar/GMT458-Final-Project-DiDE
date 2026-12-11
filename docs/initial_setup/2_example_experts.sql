-- set_config(..., true) lasts only for the current transaction,
-- so it must share one transaction with the INSERT
BEGIN;

-- 1) Introduce the password directly to the trigger
SELECT set_config('app.password_plain', '12345Aa!.', true);

-- 2) Add users
INSERT INTO public.users (
    username,
    password_hash,
    role,
    name,
    email,
    email_verified,
    is_verified,
    is_active
)
SELECT
    u.username,
    crypt('12345Aa!.', gen_salt('bf', 10)),
    'user',
    NULL,
    u.email,
    true,
    true,
    true
FROM (VALUES
    -- CBS Genel Müdürlüğü
    ('cbs1', 'cbs1@csb.gov.tr'),
    ('cbs2', 'cbs2@csb.gov.tr'),
    ('cbs3', 'cbs3@csb.gov.tr'),
    ('cbs4', 'cbs4@csb.gov.tr'),
    ('cbs5', 'cbs5@csb.gov.tr'),
    ('cbs6', 'cbs6@csb.gov.tr'),
    ('cbs7', 'cbs7@csb.gov.tr'),
    -- AFAD
    ('afad1', 'afad1@afad.gov.tr'),
    ('afad2', 'afad2@afad.gov.tr'),
    ('afad3', 'afad3@afad.gov.tr'),
    ('afad4', 'afad4@afad.gov.tr'),
    ('afad5', 'afad5@afad.gov.tr'),
    ('afad6', 'afad6@afad.gov.tr'),
    ('afad7', 'afad7@afad.gov.tr'),
    -- Hacettepe University
    ('hacettepe1', 'hacettepe1@hacettepe.edu.tr'),
    ('hacettepe2', 'hacettepe2@hacettepe.edu.tr'),
    ('hacettepe3', 'hacettepe3@hacettepe.edu.tr'),
    ('hacettepe4', 'hacettepe4@hacettepe.edu.tr'),
    ('hacettepe5', 'hacettepe5@hacettepe.edu.tr'),
    ('hacettepe6', 'hacettepe6@hacettepe.edu.tr'),
    ('hacettepe7', 'hacettepe7@hacettepe.edu.tr')
) AS u(username, email);

COMMIT;
