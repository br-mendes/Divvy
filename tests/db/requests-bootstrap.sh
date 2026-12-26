#!/usr/bin/env bash
# Isolated synthetic fixture matching the missing predecessor table; no live DB.
set -euo pipefail
umask 077
cd "$(dirname "$0")/../.."
unset PGHOSTADDR PGOPTIONS PGSERVICE PGSERVICEFILE PGPASSWORD PGSSLMODE
if ! command -v initdb >/dev/null; then export PATH="$(pg_config --bindir):$PATH"; fi
dir=$(mktemp -d)
trap 'pg_ctl -D "$dir/data" -m fast stop >/dev/null 2>&1 || true; rm -rf "$dir"' EXIT
export PGHOST=127.0.0.1 PGPORT=55541 PGUSER=divvy_local PGDATABASE=postgres PGPASSFILE="$dir/pgpass"
openssl rand -hex 32 >"$dir/password"
printf '127.0.0.1:%s:*:divvy_local:%s\n' "$PGPORT" "$(cat "$dir/password")" >"$PGPASSFILE"
initdb -D "$dir/data" -U "$PGUSER" --no-locale -E UTF8 -A scram-sha-256 --pwfile="$dir/password" >/dev/null
pg_ctl -D "$dir/data" -l "$dir/log" -o "-p $PGPORT -c listen_addresses=127.0.0.1 -c unix_socket_directories=''" start
createdb -w divvy_bootstrap
export PGDATABASE=divvy_bootstrap
sql(){ psql -w -qX -v ON_ERROR_STOP=1 "$@"; }
preflight(){ sql -v phase="$1" -f supabase/maintenance/reconciled-live-preflight.sql; }
reject(){ if sql -f "$1" >"$dir/reject.log" 2>&1; then echo "Unexpected success: $1" >&2; exit 1; fi; }
sql -f tests/db/reconciled-preflight-fixture.sql
# Remove only the known empty mock table in this disposable database.
sql -c 'drop table public.divvy_requests'
if preflight before >"$dir/missing.log" 2>&1; then echo 'Missing table accepted' >&2; exit 1; fi
grep -F 'Relação necessária ausente: public.divvy_requests' "$dir/missing.log"
sql -f supabase/maintenance/prepare-missing-divvy-requests.sql
reject supabase/maintenance/prepare-missing-divvy-requests.sql
reject supabase/maintenance/activate-prepared-divvy-requests.sql
preflight before
sql -f tests/db/requests-bootstrap-before.sql
for file in 20261225023000_member_departure_history.sql 20261225024000_balance_snapshot.sql \
  20261225024500_expense_csv_snapshot.sql 20261225025000_guard_archived_financial.sql \
  20261225025500_expense_revision.sql 20261225030000_membership_receipts.sql 20261225030500_invitation_receipts.sql; do
  sql -f "supabase/migrations/$file"
done
preflight after
sql -f tests/db/requests-bootstrap-no-write.sql
# Activation must not accept an unexplained extra permissive policy.
sql -c 'create policy fixture_extra_request on public.divvy_requests for select to authenticated using(true)'
reject supabase/maintenance/activate-prepared-divvy-requests.sql
sql -c 'drop policy fixture_extra_request on public.divvy_requests'
sql -c 'alter table public.divvy_requests disable trigger removal_receipt_provenance'
reject supabase/maintenance/activate-prepared-divvy-requests.sql
sql -c 'alter table public.divvy_requests enable trigger removal_receipt_provenance'
sql -f supabase/maintenance/activate-prepared-divvy-requests.sql
reject supabase/maintenance/activate-prepared-divvy-requests.sql
preflight after
sql -f tests/db/requests-bootstrap-after.sql
echo 'Missing requests table, isolated preparation, exact seven migrations and activated receipt policies: PASS'
