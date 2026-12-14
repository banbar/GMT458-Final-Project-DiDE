# DiDe web application image.
#   docker build -t dide .
#   docker compose -f docker-compose.app.yml up        (app + PostGIS)
FROM node:22-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
# bcrypt ships prebuilt binaries for linux amd64/arm64, so no compiler is needed.
RUN npm ci --omit=dev --no-audit --no-fund

FROM node:22-bookworm-slim
ENV NODE_ENV=production \
    PORT=3000 \
    OSRM_AUTOSTART=false
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY --chown=node:node . .
# Uploaded photos/videos live on a volume so they survive container updates.
RUN mkdir -p public/uploads && chown -R node:node public/uploads
USER node
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=3s --start-period=30s --retries=5 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "index.js"]
