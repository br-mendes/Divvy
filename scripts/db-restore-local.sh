#!/usr/bin/env bash
set -euo pipefail
umask 077
: "${1:?Encrypted archive path required}"
: "${2:?New local database name required}"
[[ $2 =~ ^divvy_rehearsal_[a-z0-9_]+$ ]] || exit 2
unset PGSERVICE PGSERVICEFILE PGHOSTADDR PGOPTIONS
export PGHOST=127.0.0.1 PGDATABASE=postgres
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
node "$(dirname "$0")/archive.mjs" open "$1" "$tmp/data"
pg_restore --list "$tmp/data" | grep -vE " SCHEMA - public( |$)" >"$tmp/list"
createdb --template="${DIVVY_LOCAL_TEMPLATE:-template0}" --no-password --maintenance-db=postgres "$2"
pg_restore --no-password --exit-on-error --use-list="$tmp/list" --single-transaction --no-owner --no-acl -d "$2" "$tmp/data"
