#!/usr/bin/env bash
# Creates a DiDE supervisor account with two-factor authentication (2FA)
# without writing the password or the 2FA key into a file.
#
#   bash docs/initial_setup/add_supervisor.sh <username> "<name>" <email> [DATABASE_URL]
#
# * Needs the Docker setup running (containers dide-app and dide-db).
# * The 2FA key comes from the TOTP_SECRET environment variable; if it is not set, a new
#   key is generated with the app's own library (speakeasy). A QR code is shown in the
#   terminal: scan it with Google Authenticator or a similar app. Do not share it.
#   Use the same TOTP_SECRET for the local and the live database to keep one phone entry.
# * The password is asked for and not shown. Policy: at least 8 characters, a lower-case
#   letter, an upper-case letter and a symbol.
# * Without DATABASE_URL the account is created in the local Docker database; with it
#   (for example the Neon connection string) in that database.
set -euo pipefail

U="${1:?username}"; NAME="${2:?name}"; EMAIL="${3:?email}"; DBURL="${4:-}"
# Clean a pasted connection string: drop surrounding spaces/quotes and a leading "psql ".
DBURL=$(printf '%s' "$DBURL" | sed -E "s/^[[:space:]]*(psql[[:space:]]+)?['\"]?//; s/['\"]?[[:space:]]*$//")
if [ -n "$DBURL" ] && ! printf '%s' "$DBURL" | grep -Eq '^postgres(ql)?://'; then
  echo "The database address must start with postgresql:// – copy it again from Neon (Connect → Copy snippet)."; exit 1
fi
# Keep only the address part and use plain sslmode=require (older psql versions reject
# some newer query parameters such as channel_binding).
[ -n "$DBURL" ] && DBURL="${DBURL%%\?*}?sslmode=require"

# 1) Password first (hidden), checked against the same policy as the database trigger
while :; do
  read -r -s -p "Password for ${U} (hidden while typing): " PW; echo
  read -r -s -p "Repeat the password: " PW2; echo
  if [ "$PW" != "$PW2" ]; then echo "Passwords do not match – try again."; continue; fi
  if [ ${#PW} -lt 8 ] || ! [[ $PW =~ [a-z] ]] || ! [[ $PW =~ [A-Z] ]] || ! [[ $PW =~ [^a-zA-Z0-9] ]]; then
    echo "Needs at least 8 characters, a lower-case and an upper-case letter and a symbol – try again."; continue
  fi
  break
done

if [ -n "$DBURL" ]; then
  PSQL=(docker exec -i dide-db psql "$DBURL")
else
  PSQL=(docker exec -i dide-db psql -U postgres -d dide_db)
fi

# 2) Check the connection and that the user name is free before showing any 2FA code
EXISTS=$("${PSQL[@]}" -tAq -v ON_ERROR_STOP=1 -v u="$U" <<'SQL'
SELECT count(*) FROM public.users WHERE username = :'u';
SQL
) || { echo "Could not connect to the database."; exit 1; }
[ "$EXISTS" = "0" ] || { echo "User '${U}' already exists in this database."; exit 1; }

# 3) 2FA key: from TOTP_SECRET, otherwise a new one (never printed as text)
if [ -z "${TOTP_SECRET:-}" ]; then
  TOTP_SECRET=$(docker exec dide-app node -e "console.log(require('speakeasy').generateSecret({length: 20}).base32)")
fi
OTPAUTH="otpauth://totp/DiDe%20(${U})?secret=${TOTP_SECRET}&issuer=DiDe"
echo "Scan this QR code with your authenticator app. Do not take a screenshot of it."
docker exec dide-app node -e "require('qrcode-terminal').generate(process.argv[1], {small: true})" "$OTPAUTH"
read -r -p "After scanning, press Enter – the screen is then cleared and the account is created ... " _
printf '\033[2J\033[3J\033[H'   # clear screen and scrollback so the QR code is not left visible

# 4) Create the account
"${PSQL[@]}" -v ON_ERROR_STOP=1 -q \
  -v u="$U" -v n="$NAME" -v e="$EMAIL" -v pw="$PW" -v s="$TOTP_SECRET" <<'SQL'
BEGIN;
-- the users trigger checks the password policy on the plain password
SELECT set_config('app.password_plain', :'pw', true) \g /dev/null
INSERT INTO public.users (username, password_hash, role, name, email,
                          email_verified, is_verified, is_active,
                          two_factor_secret, two_factor_enabled)
VALUES (:'u', crypt(:'pw', gen_salt('bf', 10)), 'supervisor', :'n', :'e',
        TRUE, TRUE, TRUE, :'s', TRUE);
COMMIT;
SQL

echo "Supervisor '${U}' created. Log in with the password and the 6-digit code from the app."
