FROM node:22-bookworm-slim

WORKDIR /app
RUN chown node:node /app
COPY --chown=node:node package.json package-lock.json ./
USER node
RUN npm ci --omit=dev

COPY --chown=node:node index.js environmental-severity.js deployment.js ./
COPY --chown=node:node docs/initial_setup/1_database_tables.sql docs/initial_setup/
COPY --chown=node:node public/ public/
COPY --chown=node:node i18n/ i18n/
RUN mkdir -p public/uploads

EXPOSE 3000
CMD ["node", "index.js"]
