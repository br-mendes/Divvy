#!/usr/bin/env bash
# Known forecast semantics rehearsal. This is not a choice of business rule.
# This isolated cluster does not access caller data/credentials or hosted DB.
set -euo pipefail
cd "$(dirname "$0")/../.."
umask 077
unset PGHOSTADDR PGOPTIONS PGSERVICE PGSERVICEFILE PGPASSWORD PGSSLMODE
if ! command -v initdb >/dev/null; then export PATH="$(pg_config --bindir):$PATH"; fi
dir=$(mktemp -d)
trap 'pg_ctl -D "$dir/data" -m fast stop >/dev/null 2>&1 || true; rm -rf "$dir"' EXIT
export PGHOST=127.0.0.1 PGPORT=55536 PGUSER=divvy_local PGDATABASE=postgres PGPASSFILE="$dir/pgpass"
openssl rand -hex 32 >"$dir/password"
printf '127.0.0.1:%s:*:divvy_local:%s\n' "$PGPORT" "$(cat "$dir/password")" >"$PGPASSFILE"
initdb -D "$dir/data" -U "$PGUSER" --no-locale -E UTF8 -A scram-sha-256 --pwfile="$dir/password" >/dev/null
pg_ctl -D "$dir/data" -l "$dir/log" -o "-p $PGPORT -c listen_addresses=127.0.0.1 -c unix_socket_directories=''" start
createdb divvy_test
export PGDATABASE=divvy_test
# Reuse the pinned combined migration fixture, inserting the legacy test
# state immediately before the seven candidate migrations (unchanged order).
(
 cd tests/db
 marker='^-- Install the seven reconciled migrations'
 grep -q "$marker" reconciled-finance-fixture.sql
 awk -v marker="$marker" '$0 ~ marker { exit } { print }' reconciled-finance-fixture.sql | psql -qX -v ON_ERROR_STOP=1 -f -
 psql -qX -v ON_ERROR_STOP=1 -f archive-projection-legacy-fixture.sql
 awk -v marker="$marker" '$0 ~ marker { found=1 } found { print }' reconciled-finance-fixture.sql | psql -qX -v ON_ERROR_STOP=1 -f -
 psql -qX -v ON_ERROR_STOP=1 -f archive-projection-gate.sql
)
echo 'Archived forecast behavior reproduced; business-rule decision remains open. Synthetic DB only.'
