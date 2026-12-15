#!/usr/bin/env bash
# This suite creates a separate disposable cluster; nothing targets Supabase.
set -euo pipefail
cd "$(dirname "$0")/../.."
if ! command -v initdb >/dev/null; then export PATH="$(pg_config --bindir):$PATH"; fi
unset PGHOSTADDR PGOPTIONS PGSERVICE PGSERVICEFILE PGPASSWORD PGSSLMODE
dir=$(mktemp -d)
trap 'pg_ctl -D "$dir/data" -m fast stop >/dev/null 2>&1 || true; rm -rf "$dir"' EXIT
export PGHOST=127.0.0.1 PGPORT=55504 PGUSER=divvy_local PGDATABASE=postgres PGPASSFILE="$dir/pgpass"
umask 077
openssl rand -hex 32 >"$dir/password"
printf '127.0.0.1:%s:*:divvy_local:%s\n' "$PGPORT" "$(cat "$dir/password")" >"$PGPASSFILE"
initdb -D "$dir/data" -U "$PGUSER" --no-locale -E UTF8 -A scram-sha-256 --pwfile="$dir/password" >/dev/null
pg_ctl -D "$dir/data" -l "$dir/log" -o "-p $PGPORT -c listen_addresses=127.0.0.1 -c unix_socket_directories=''" start
createdb divvy_test
export PGDATABASE=divvy_test
psql -qX -v ON_ERROR_STOP=1 -f tests/db/fixture.sql -f tests/db/attachment-storage-fixture.sql -f supabase/migrations/20261215190200_scope_private_expense_attachment_storage.sql -f tests/db/attachment-storage-check.sql
echo 'Private attachment storage checks passed'
