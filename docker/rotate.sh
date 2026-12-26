#!/usr/bin/env bash
# Rotate only the local demo supervisor and session key. Keep existing volumes.
set -euo pipefail
cd "$(dirname "$0")/.."
umask 077
file=docker/.env.demo
test -s "$file"
tmp=$(mktemp "$file.XXXXXX")
trap 'rm -f "$tmp"' EXIT
{
  grep -E '^DEMO_(DB|EMAIL|KEY)=' "$file"
  printf 'DEMO_JWT='
  openssl rand -hex 32
  printf 'DEMO_PASSWORD=Aa7.'
  openssl rand -hex 14
  printf 'DEMO_BASE32='
  openssl rand -hex 20 | tr '0123456789abcdef' 'ABCDEFGHIJKLMNOP'
} > "$tmp"
unset DEMO_PASSWORD DEMO_BASE32 DEMO_JWT
compose() {
  docker compose --env-file "$tmp" -p dide-demo -f compose.demo.yaml "$@"
}
compose stop app
compose up -d --wait db
compose run --rm --no-deps -T app node - <<'JS'
const {Client} = require('pg');
const bcrypt = require('bcrypt');
const db = new Client();
async function rotate() {
  const {PGDATABASE,PGHOST,DEMO_PASSWORD,DEMO_BASE32} = process.env;
  if (PGDATABASE !== 'dide_demo' || PGHOST !== 'db') throw Error('Unexpected target');
  await db.connect();
  try {
    await db.query('BEGIN');
    await db.query("SELECT set_config('app.password_plain',$1,true)",[DEMO_PASSWORD]);
    const result = await db.query(`UPDATE users SET password_hash=$1,
      two_factor_enabled=true,two_factor_secret=$2
      WHERE username='demo_admin' AND role='supervisor'`,
      [await bcrypt.hash(DEMO_PASSWORD,10), DEMO_BASE32]);
    if (result.rowCount !== 1) throw Error('Expected one supervisor');
    await db.query('COMMIT');
  } catch (e) {
    await db.query('ROLLBACK');
    throw e;
  } finally { await db.end(); }
}
rotate().catch(()=>{console.error('Demo update failed');process.exitCode=1;});
JS
mv "$tmp" "$file"
bash docker/demo.sh up
