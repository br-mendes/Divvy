#!/usr/bin/env bash
# The harness has just created an empty, disposable cluster.
set -euo pipefail
[[ ${PGHOST:-} == 127.0.0.1 && ${PGDATABASE:-} == divvy_test ]] || exit 2
createdb -T divvy_test divvy_guard
export PGDATABASE=divvy_guard
psql -X -v ON_ERROR_STOP=1 -c "insert into divvy_members values ('00000000-0000-0000-0000-000000000010','00000000-0000-0000-0000-000000000002','member')"
log=$(mktemp)
trap 'rm -f "$log"' EXIT
if psql -X -v ON_ERROR_STOP=1 -f supabase/migrations/20261212163000_membership_bridge.sql >"$log" 2>&1; then
  echo 'Migration accepted an unreviewed participant' >&2
  exit 1
fi
grep -q 'Review changed memberships' "$log"
[[ $(psql -XAtc "select count(*) from divvy_members where role='member'") == 1 ]]
[[ $(psql -XAtc "select count(*) from divvymembers") == 1 ]]
echo 'Migration refused changed baseline without modifying existing records'
