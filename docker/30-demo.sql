\set ON_ERROR_STOP on
\getenv app_password DIDE_APP_PASSWORD
\getenv demo_password DIDE_DEMO_PASSWORD
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE ROLE dide_web LOGIN PASSWORD :'app_password';
GRANT CREATE ON DATABASE dide_demo TO dide_web;
GRANT USAGE, CREATE ON SCHEMA public TO dide_web;
SET LOCAL ROLE dide_web;
\i /opt/dide/schema.sql
INSERT INTO public.users(username,password_hash,role,name,email,email_verified,is_verified,is_active)
VALUES ('demo_supervisor',crypt(:'demo_password',gen_salt('bf',10)),'supervisor','Demo','demo@example.invalid',true,true,true);
\i /opt/dide/points.sql
COMMIT;
