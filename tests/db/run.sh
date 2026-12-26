#!/usr/bin/env bash
# Disposable cluster. Do not use the database or credentials of the caller.
set -euo pipefail
umask 077
cd "$(dirname "$0")/../.."
unset PGHOSTADDR PGOPTIONS PGSERVICE PGSERVICEFILE PGPASSWORD PGSSLMODE
if ! command -v initdb >/dev/null; then export PATH="$(pg_config --bindir):$PATH"; fi
dir=$(mktemp -d)
trap 'pg_ctl -D "$dir/data" -m fast stop >/dev/null 2>&1 || true; rm -rf "$dir"' EXIT
export PGHOST=127.0.0.1 PGPORT=55483 PGUSER=divvy_local PGDATABASE=postgres PGPASSFILE="$dir/pgpass"
openssl rand -hex 32 >"$dir/password"
printf '127.0.0.1:%s:*:divvy_local:%s\n' "$PGPORT" "$(cat "$dir/password")" >"$PGPASSFILE"
initdb -D "$dir/data" -U "$PGUSER" --no-locale -E UTF8 -A scram-sha-256 --pwfile="$dir/password" >/dev/null
pg_ctl -D "$dir/data" -l "$dir/log" -o "-p $PGPORT -c listen_addresses=127.0.0.1 -c unix_socket_directories=''" start
createdb divvy_test
export PGDATABASE=divvy_test
psql -X -v ON_ERROR_STOP=1 -f tests/db/fixture.sql
psql -X -v ON_ERROR_STOP=1 -c "create role service_role; create function public.create_divvy() returns integer language sql as 'select 1'; grant execute on function public.create_divvy() to authenticated"
node scripts/prepare-rpc-rollout.mjs | psql -X -v ON_ERROR_STOP=1
test "$(psql -X -Atc "select has_function_privilege('authenticated','public.create_divvy()','EXECUTE')")" = t
test "$(psql -X -Atc "select not has_function_privilege('authenticated','public.divvy_save_expense(uuid,uuid,jsonb,jsonb)','EXECUTE')")" = t
psql -X -v ON_ERROR_STOP=1 -f supabase/migrations/20261212160000_atomic_expenses.sql
bash tests/db/guard.sh
psql -X -v ON_ERROR_STOP=1 \
  -f supabase/migrations/20261212163000_membership_bridge.sql -f tests/db/members.sql -f tests/db/atomic.sql -f tests/db/recurring.sql -f tests/db/payments.sql
psql -X -v ON_ERROR_STOP=1 -f tests/db/recurrence-eligibility.sql -f tests/db/financial-closure-dashboard.sql
bash tests/db/financial-closure-concurrency.sh
psql -X -v ON_ERROR_STOP=1 -f tests/db/confirmed-group-settlement.sql
psql -X -v ON_ERROR_STOP=1 -f tests/db/multi-account-divvy-flow.sql
bash tests/db/recovery.sh

bash tests/db/retire-broadcastmessages.sh

bash tests/db/retire-legacy-settlements.sh

bash tests/db/retire-user-balances.sh

bash tests/db/retire-legacy-recurrence.sh

bash tests/db/retire-legacy-transactions.sh

bash tests/db/restrict-legacy-payment-functions.sh

psql -X -v ON_ERROR_STOP=1 -f tests/db/audit-account-removal.sql

psql -X -v ON_ERROR_STOP=1 -f tests/db/audit-owner-scope.sql

psql -X -v ON_ERROR_STOP=1 -f tests/db/category-reorder-fixture.sql -f supabase/maintenance/enable-category-reorder.sql -f tests/db/category-reorder.sql

bash tests/db/audit-account-race.sh

bash tests/db/atomic-period-locking.sh

bash tests/db/expense-create-idempotency.sh

bash tests/db/attachment-storage.sh

bash tests/db/member-departure.sh

bash tests/db/expense-csv-snapshot.sh

bash tests/db/archived-financial-guard.sh

bash tests/db/expense-revision.sh

bash tests/db/balance-snapshot.sh

bash tests/db/membership-receipts.sh

bash tests/db/invitation-receipts.sh

bash tests/db/reconciled-finance.sh

bash tests/db/reconciled-preflight.sh

bash tests/db/requests-bootstrap.sh
