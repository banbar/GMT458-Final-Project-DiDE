# DiDE application image (the database runs in its own PostGIS container)
FROM node:22-bookworm-slim

ENV NODE_ENV=production
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY index.js ./
COPY lib ./lib
COPY public ./public
COPY i18n ./i18n
COPY licenses ./licenses
COPY docker/start.js docker/demo_data.sql ./docker/
COPY docs/initial_setup/1_database_tables.sql ./docs/initial_setup/
COPY case_study/Hacettepe/existing_data/boundary.geojson ./case_study/Hacettepe/existing_data/boundary.geojson

# The app writes uploads and caches; everything else stays read-only for the "node" user.
RUN mkdir -p public/uploads .dide_cache \
 && chown -R node:node public/uploads .dide_cache case_study
USER node

ENV PORT=3000 CASE_STUDY=Hacettepe OSRM_AUTOSTART=false
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=5s --start-period=30s --retries=6 \
  CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["node", "docker/start.js"]
