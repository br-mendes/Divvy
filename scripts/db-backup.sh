#!/usr/bin/env bash
set -euo pipefail
umask 077
: "${PGDATABASE:?Configure PGDATABASE, PGHOST, PGUSER and PGPASSFILE}"
: "${PGHOST:?Provide explicit host}"
: "${DIVVY_KEY_FILE:?Provide an existing private 32-byte key outside the repository}"
: "${1:?Encrypted archive output required}"
case "$PGHOST" in localhost|127.0.0.1|/*) ;; *) export PGSSLMODE=verify-full ;; esac
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
pg_dump --no-password --format=custom --schema=public --schema=divvy_recurrence_private --no-owner --lock-wait-timeout=5s --file="$tmp/data"
pg_restore --list "$tmp/data" >/dev/null
node "$(dirname "$0")/archive.mjs" seal "$tmp/data" "$1"
