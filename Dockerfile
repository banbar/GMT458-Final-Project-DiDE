# Dockerfile for DiDE (Digital Detectives of Environment)
# Extended with Spatial Heatmap & Analytics Dashboard (GMT 458 Final Project)

FROM node:22-alpine

WORKDIR /app

# Install curl for Docker HEALTHCHECK
RUN apk add --no-cache curl

# Copy dependency manifests first for layer caching
COPY package.json package-lock.json ./

RUN npm ci --omit=dev

# Copy application source
COPY . .

# Ensure uploads directory exists and is writable
RUN mkdir -p public/uploads && chown -R node:node /app

USER node

ENV NODE_ENV=production
ENV PORT=3000
ENV OSRM_AUTOSTART=false

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD curl -fsS http://127.0.0.1:${PORT}/api/health || exit 1

CMD ["node", "index.js"]
