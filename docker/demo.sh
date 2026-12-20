#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
file=docker/.env.demo
umask 077
if [[ ! -f "$file" ]]; then
  [[ ${1:-} == up ]] || { echo "Run bash docker/demo.sh up first"; exit 1; }
  tmp=$(mktemp "$file.XXXXXX")
  trap 'rm -f "$tmp"' EXIT
  {
    for key in DB JWT EMAIL KEY; do
      printf 'DEMO_%s=' "$key"
      openssl rand -hex 32
    done
    printf 'DEMO_PASSWORD=Aa7.'
    openssl rand -hex 14
    printf 'DEMO_BASE32='
    openssl rand -hex 20 | tr '0123456789abcdef' 'ABCDEFGHIJKLMNOP'
  } > "$tmp"
  ln "$tmp" "$file"
fi
compose() {
  docker compose --env-file "$file" -p dide-demo -f compose.demo.yaml "$@"
}
case ${1:-} in
  up) compose up -d --build --wait && compose exec -T app node scripts/check-analytics.js ;;
  login) echo 'Username: demo_admin'; grep -E '^DEMO_(PASSWORD|BASE32)=' "$file" ;;
  ps|stop|down) compose "$1" ;;
  logs) compose logs --tail 60 ;;
  *) echo 'Usage: bash docker/demo.sh up|login|ps|logs|stop|down'; exit 2 ;;
esac
