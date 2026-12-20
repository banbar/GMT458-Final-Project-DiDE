FROM node:22-bookworm-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY index.js analytics.js LICENSE ./
COPY public/ public/
COPY i18n/ i18n/
COPY licenses/ licenses/
COPY case_study/ case_study/
COPY docker/seed.js docker/
COPY scripts/check-analytics.js scripts/
COPY tests/analytics.test.js tests/
RUN mkdir -p public/uploads .dide_cache && chown node:node public/uploads .dide_cache
USER node
RUN node --test tests/analytics.test.js
EXPOSE 3000
CMD ["node","index.js"]
