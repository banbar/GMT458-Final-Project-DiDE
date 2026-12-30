FROM node:22-bookworm-slim

ENV NODE_ENV=production
WORKDIR /app
RUN chown node:node /app
USER node

COPY --chown=node:node package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund

COPY --chown=node:node index.js LICENSE ./
COPY --chown=node:node i18n/ ./i18n/
COPY --chown=node:node licenses/ ./licenses/
COPY --chown=node:node public/ ./public/
COPY --chown=node:node case_study/ ./case_study/
COPY --chown=node:node qfield-DiDe/ ./qfield-DiDe/
COPY --chown=node:node docs/ ./docs/

EXPOSE 3000
CMD ["node", "index.js"]
