# DiDE (Digital Detectives of Environment) - Hardened Production Dockerfile
FROM node:22-slim

# Install curl for container healthcheck & sharp runtime libs
RUN apt-get update && apt-get install -y --no-install-recommends curl ca-certificates \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Install production dependencies first (leverages Docker layer cache)
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

# Copy application source
COPY index.js ./
COPY security ./security
COPY public ./public
COPY i18n ./i18n
COPY licenses ./licenses
COPY case_study ./case_study

# Ensure uploads directory exists and transfer ownership to non-root node user
RUN mkdir -p /app/public/uploads && chown -R node:node /app

ENV NODE_ENV=production
ENV PORT=3000

EXPOSE 3000

# Run as non-root user for container security (least privilege)
USER node

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD curl -fsS http://127.0.0.1:3000/health || exit 1

CMD ["node", "index.js"]
