#!/usr/bin/env bash
# One-time setup on a fresh Ubuntu 24.04 server (run as the ubuntu user, Docker installed).
#   DIDE_DOMAIN=<ip-with-dashes>.sslip.io bash deploy/server-setup.sh
set -euo pipefail
: "${DIDE_DOMAIN:?set DIDE_DOMAIN}"
REPO=${REPO:-https://github.com/dilamakar/GMT458-Final-Project-DiDE.git}
cd /opt/dide
[ -d .git ] || git clone "$REPO" .
if [ ! -f .env ]; then
  umask 077
  cat > .env <<ENV
DIDE_DOMAIN=$DIDE_DOMAIN
PGDATABASE=dide_db
PGUSER=dide
PGPASSWORD=$(openssl rand -hex 24)
JWT_SECRET=$(openssl rand -hex 32)
EMAIL_ENCRYPTION_KEY=k$(openssl rand -hex 31)
DEFAULT_LANG=EN
CASE_STUDY=Hacettepe
DIDE_TAG=latest
ENV
fi
docker compose -f docker-compose.app.yml -f deploy/docker-compose.prod.yml pull
docker compose -f docker-compose.app.yml -f deploy/docker-compose.prod.yml up -d
