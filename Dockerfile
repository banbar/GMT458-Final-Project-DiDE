# DiDE web application image
FROM node:22-bookworm-slim

ENV NODE_ENV=production
WORKDIR /app

# Install dependencies first so this layer is cached between code changes
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

# Application source
COPY . .

# Routing (OSRM) runs in separate containers; the app must not try to start them itself
ENV OSRM_AUTOSTART=false \
    PORT=3000

# Run as the non-root "node" user that ships with the base image
RUN mkdir -p /app/public/uploads /app/.dide_cache && chown -R node:node /app
USER node

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD node -e "fetch('http://localhost:'+(process.env.PORT||3000)+'/api/config').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "index.js"]
