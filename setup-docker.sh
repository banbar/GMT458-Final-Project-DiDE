#!/usr/bin/env bash
# One-command start of DiDE in Docker (for peers and the instructor).
#
#   ./setup-docker.sh            build the image from this repository and start
#   ./setup-docker.sh --pull     use the ready-made image ghcr.io/rabiademr/dide-app instead of building
#   ./setup-docker.sh --seed     also load 50,000 synthetic events (to see viewport loading / clustering)
#   (the options can be combined)
#
# On the first run docker.env is created from docker.env.example and the three secrets
# (PGPASSWORD, JWT_SECRET, EMAIL_ENCRYPTION_KEY) are filled with random values.
# An existing docker.env is never overwritten.
set -euo pipefail
cd "$(dirname "$0")"

PULL=false; SEED=false
for a in "$@"; do
  case "$a" in
    --pull) PULL=true ;;
    --seed) SEED=true ;;
    -h|--help) sed -n '2,10p' "$0"; exit 0 ;;
    *) echo "Unknown option: $a (use --pull and/or --seed)"; exit 1 ;;
  esac
done

command -v docker >/dev/null || { echo "Docker is not installed or not running."; exit 1; }

random_hex() {
  if command -v openssl >/dev/null; then openssl rand -hex 32
  else od -An -N32 -tx1 /dev/urandom | tr -d ' \n'; fi
}

if [ ! -f docker.env ]; then
  echo "Creating docker.env with random secrets ..."
  PGP=$(random_hex); JWT=$(random_hex); EK=$(random_hex)
  awk -v pgp="$PGP" -v jwt="$JWT" -v ek="$EK" '
    /^PGPASSWORD=$/            { print "PGPASSWORD=" pgp; next }
    /^JWT_SECRET=$/            { print "JWT_SECRET=" jwt; next }
    /^EMAIL_ENCRYPTION_KEY=$/  { print "EMAIL_ENCRYPTION_KEY=" ek; next }
    { print }' docker.env.example > docker.env
  chmod 600 docker.env
else
  echo "Using the existing docker.env"
fi

COMPOSE=(docker compose --env-file docker.env -f docker-compose.app.yml)

if $PULL; then
  echo "Pulling ghcr.io/rabiademr/dide-app:latest ..."
  docker pull ghcr.io/rabiademr/dide-app:latest
  docker tag ghcr.io/rabiademr/dide-app:latest dide-app:latest
  "${COMPOSE[@]}" up -d --wait
else
  "${COMPOSE[@]}" up -d --build --wait
fi

if $SEED; then
  echo "Loading 50,000 synthetic events ..."
  docker exec -i dide-db psql -q -U postgres -d dide_db -v n=50000 < performance/seed_events.sql
fi

cat <<'EOF'

DiDE is running:  http://localhost:3000
  example users:  see docs/initial_setup/2_example_experts.sql (password 12345Aa!.)
  logs:           docker compose --env-file docker.env -f docker-compose.app.yml logs -f app
  stop:           docker compose --env-file docker.env -f docker-compose.app.yml down
  reset all data: docker compose --env-file docker.env -f docker-compose.app.yml down -v
EOF
