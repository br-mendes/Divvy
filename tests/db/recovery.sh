#!/usr/bin/env bash
set -euo pipefail
umask 077
[[ ${PGHOST:-} == 127.0.0.1 && ${PGDATABASE:-} == divvy_test ]] || exit 2
dir=$(mktemp -d)
trap 'rm -rf "$dir"' EXIT
export DIVVY_KEY_FILE="$dir/key"
openssl rand 32 >"$DIVVY_KEY_FILE"
bash scripts/db-backup.sh "$dir/snapshot"
check='select md5(string_agg(row_to_json(s)::text, chr(10) order by s.expenseid,s.participantuserid)) from public.expensesplits s'
before=$(psql -XAt -v ON_ERROR_STOP=1 -c "$check")
[[ -n "$before" ]]
createdb divvy_mock_template
psql -X -v ON_ERROR_STOP=1 -d divvy_mock_template -f tests/db/auth.sql
export DIVVY_LOCAL_TEMPLATE=divvy_mock_template
bash scripts/db-restore-local.sh "$dir/snapshot" divvy_rehearsal_test
after=$(psql -XAt -d divvy_rehearsal_test -v ON_ERROR_STOP=1 -c "$check")
[[ "$before" == "$after" ]]
# The recurrence trigger requires its private implementation after restoring public.
[[ $(psql -XAt -d divvy_rehearsal_test -v ON_ERROR_STOP=1 -c   "select divvy_recurrence_private.next_date('2025-01-31','2025-02-28','monthly',1)") == '2025-03-31' ]]
[[ $(psql -XAt -d divvy_rehearsal_test -v ON_ERROR_STOP=1 -c   "select count(*) from pg_trigger where tgrelid='public.divvy_expense_schedules'::regclass and tgname='recurring_initial_date'") == 1 ]]
if bash scripts/db-restore-local.sh "$dir/snapshot" divvy_rehearsal_test 2>/dev/null; then exit 1; fi
printf x >> "$dir/snapshot"
if bash scripts/db-restore-local.sh "$dir/snapshot" divvy_rehearsal_corrupt 2>/dev/null; then exit 1; fi
[[ $(psql -XAtc "select count(*) from pg_database where datname='divvy_rehearsal_corrupt'") == 0 ]]
echo 'Verified restored rows, no overwrite and corrupt archive rejection'
