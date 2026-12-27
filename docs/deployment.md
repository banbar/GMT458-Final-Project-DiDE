# Hosted deployment checklist

The local Compose stack is for peer review. Use a separate database, mail service and application secrets for a hosted instance.

1. Provision PostgreSQL on a private network. Confirm that PostGIS and pgcrypto are available and run [the schema](initial_setup/1_database_tables.sql) once on the empty database. Check the role and event type configuration before collecting reports. Do not copy local user records, test fixtures or uploads.
2. Build from the root Dockerfile on the reviewed branch. Configure the platform port, a persistent volume at `/app/public/uploads` writable by the container's node user and a health check at `/api/events_all`. Set automatic deployments to off.
3. Configure `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER`, `PGPASSWORD`, fresh `JWT_SECRET` and `EMAIL_ENCRYPTION_KEY`, plus `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM_EMAIL` and `SMTP_FROM_NAME` in the host's secret settings. Check SMTP access on the chosen plan. Never run docker/demo.cjs on this service. Review certificate verification before using an external database because the inherited PGSSL option disables certificate validation.
4. Set `NODE_ENV=production`, `SITE_TITLE=DiDE Ankara`, `CASE_STUDY=Hacettepe`, `DEFAULT_LANG=TR`, `OSRM_AUTOSTART=false`, `OPEN_DATA=false`, `EVENT_TYPE_VALIDITY_UNITS=days;months;seconds` and `CORS_ORIGIN` equal to the public HTTPS origin.
5. After publication is approved, configure a protected production environment in GitHub and store the Render deploy hook as `RENDER_DEPLOY_HOOK`. GitHub's manual dispatch requires the workflow to exist on the default branch. Until then only branch push checks are configured. Ensure the host tracks the reviewed commit before triggering a deployment. A successful hook request only confirms acceptance.
6. Check the HTTPS certificate and redirect, anonymous visibility, login, mail verification, location permission, event creation, weather persistence and recurrence. Check that uploaded files survive restarts. Record the tested public URL and workflow run in the report.

[Render deploy hooks](https://render.com/docs/deploy-hooks) · [PostgreSQL extensions](https://render.com/docs/postgresql-extensions)

