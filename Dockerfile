FROM node:22-bookworm-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force
COPY --chown=node:node public ./public
COPY i18n ./i18n
COPY --chown=node:node case_study/Hacettepe/existing_data/boundary.geojson ./case_study/Hacettepe/existing_data/
COPY index.js weather.js ./
COPY docker/demo.cjs docker/render.cjs docs/initial_setup/1_database_tables.sql ./docker/
RUN mkdir -p .dide_cache && chown node:node .dide_cache public/uploads
USER node
EXPOSE 3000
CMD ["node","index.js"]
