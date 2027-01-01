# Dockerfile — DiDE (Digital Detectives of Environment)
# Packages the Node.js/Express Web-GIS server with OGC API - Features,
# PostGIS Vector Tiles (ST_AsMVT), Geofence Watch Zones, and Offline-First PWA.
# Secrets (PGPASSWORD, JWT_SECRET, EMAIL_ENCRYPTION_KEY) are injected at runtime
# via .env / docker-compose / Render environment variables — never baked into image layers.

FROM node:22-slim

ENV NODE_ENV=production \
    PORT=3000 \
    CORS_ORIGIN=* \
    SITE_TITLE=DiDE \
    SITE_LOGO_URL=/DiDe-Logo.png \
    DEFAULT_LANG=EN \
    CASE_STUDY=Hacettepe \
    MAP_INITIAL_LAT=39.8700 \
    MAP_INITIAL_LNG=32.7340 \
    MAP_INITIAL_ZOOM=15 \
    restrictGNSS=false \
    OPEN_DATA=true \
    OSRM_AUTOSTART=false \
    EVENT_TYPE_VALIDITY_UNITS=days;months;seconds \
    LICENSE_CITIZEN=citizen_license.txt \
    LICENSE_EXPERT=expert_license.txt \
    LICENSE_SUPERVISOR=supervisor_license.txt \
    AUTO_BOOTSTRAP_DB=true \
    AUTO_SEED_DEMO=true

WORKDIR /app

# Install curl for container health checks
RUN apt-get update && apt-get install -y --no-install-recommends curl ca-certificates \
    && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY index.js ./
COPY routes ./routes
COPY services ./services
COPY scripts ./scripts
COPY i18n ./i18n
COPY licenses ./licenses
COPY public ./public
COPY docs/initial_setup ./docs/initial_setup
COPY case_study/Hacettepe ./case_study/Hacettepe

RUN mkdir -p /app/public/uploads

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=25s --retries=3 \
  CMD curl -fsS "http://127.0.0.1:${PORT:-3000}/health" || exit 1

CMD ["sh", "-c", "node scripts/bootstrap-db.js && node index.js"]
