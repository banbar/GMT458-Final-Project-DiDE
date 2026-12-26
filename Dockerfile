FROM node:24-bookworm-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && node -e "require('bcrypt');require('mime-types')" && npm cache clean --force
COPY index.js spatial-analysis.js LICENSE ./
COPY docker/check-demo.cjs ./
COPY public/ public/
COPY i18n/ i18n/
COPY licenses/ licenses/
COPY --chown=node:node case_study/Hacettepe/existing_data/ case_study/Hacettepe/existing_data/
RUN node --check index.js && node --check spatial-analysis.js && mkdir -p public/uploads .dide_cache && chown node:node public/uploads .dide_cache
ENV PORT=3000 CASE_STUDY=Hacettepe OSRM_AUTOSTART=false
USER node
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=5s --start-period=45s --retries=6 CMD ["node","-e","fetch('http://127.0.0.1:3000/api/config').then(r=>{if(!r.ok)process.exit(1);return r.json()}).catch(()=>process.exit(1))"]
CMD ["node","index.js"]
