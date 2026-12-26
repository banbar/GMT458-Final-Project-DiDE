FROM node:26-bookworm

WORKDIR /app

COPY package.json package-lock.json ./

RUN npm ci --omit=dev

COPY . .

ENV NODE_ENV=production
ENV PORT=3000
ENV OSRM_AUTOSTART=false

EXPOSE 3000

CMD ["node", "index.js"]
