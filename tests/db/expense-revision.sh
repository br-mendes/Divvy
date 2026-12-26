#!/usr/bin/env bash
# Dedicated cluster; no provider credentials or external connectivity.
set -euo pipefail
cd "$(dirname "$0")/../.."
umask 077
unset PGHOSTADDR PGOPTIONS PGSERVICE PGSERVICEFILE PGPASSWORD PGSSLMODE
if ! command -v initdb >/dev/null; then export PATH="$(pg_config --bindir):$PATH"; fi
dir=$(mktemp -d)
trap 'pg_ctl -D "$dir/data" -m fast stop >/dev/null 2>&1 || true; rm -rf "$dir"' EXIT
export PGHOST=127.0.0.1 PGPORT=55526 PGUSER=divvy_local PGDATABASE=postgres PGPASSFILE="$dir/pgpass"
openssl rand -hex 32 >"$dir/password"
printf '127.0.0.1:%s:*:divvy_local:%s\n' "$PGPORT" "$(cat "$dir/password")" >"$PGPASSFILE"
initdb -D "$dir/data" -U "$PGUSER" --no-locale -E UTF8 -A scram-sha-256 --pwfile="$dir/password" >/dev/null
pg_ctl -D "$dir/data" -l "$dir/log" -o "-p $PGPORT -c listen_addresses=127.0.0.1 -c unix_socket_directories=''" start
createdb divvy_test
export PGDATABASE=divvy_test
psql -qX -v ON_ERROR_STOP=1 -f tests/db/member-departure-fixture.sql \
  -f supabase/migrations/20261215190100_expense_create_idempotency.sql \
  -f supabase/migrations/20261225023000_member_departure_history.sql \
  -f supabase/migrations/20261225025500_expense_revision.sql \
  -f tests/db/expense-revision.sql
echo 'Revision snapshot, create idempotency, direct split and access checks passed'
e='25500000-0000-0000-0000-000000000001'
g='00000000-0000-0000-0000-000000000010'
a='00000000-0000-0000-0000-000000000001'
rev=$(psql -qXAt -v ON_ERROR_STOP=1 -c "select revision from expenses where id='$e'")
psql -qX -v ON_ERROR_STOP=1 >"$dir/child.log" 2>&1 <<SQL &
begin;
set local role authenticated;
set local test.uid='$a';
select divvy_update_expense_revision('$g','$e','$rev','{"description":"first edit"}','[{"userid":"$a","amount_cents":1000}]');
\echo LOCKED
select pg_sleep(2);
commit;
SQL
child=$!
for _ in $(seq 1 100); do
 if grep -q '^LOCKED$' "$dir/child.log"; then break; fi
 if ! kill -0 "$child" 2>/dev/null; then cat "$dir/child.log"; exit 1; fi
 sleep .03
done
grep -q '^LOCKED$' "$dir/child.log" || { cat "$dir/child.log"; exit 1; }
psql -qX -v ON_ERROR_STOP=1 -v rev="$rev" <<SQL
set role authenticated;
set test.uid='$a';
select set_config('test.rev', :'rev', false);
do \$\$
begin
 begin
   perform divvy_update_expense_revision('$g','$e',current_setting('test.rev'),'{"description":"stale edit"}','[{"userid":"$a","amount_cents":1000}]');
   raise exception 'second concurrent edit accepted';
 exception when sqlstate 'P1481' then null; end;
 if divvy_read_expense_edit('$g','$e')#>>'{expense,description}' <> 'first edit'
 then raise exception 'first committed edit lost'; end if;
end \$\$;
SQL
wait "$child"
echo 'Two-session compare-and-set race passed'
# Row-first split mutation must fail promptly while another transaction
# holds the expense row; never deadlock or reuse a stale revision.
psql -qX -v ON_ERROR_STOP=1 >"$dir/child.log" 2>&1 <<SQL &
begin;
set local role authenticated;
set local test.uid='$a';
select 1 from expenses where id='$e' for update;
\echo LOCKED
select pg_sleep(2);
rollback;
SQL
child=$!
for _ in $(seq 1 100); do
 if grep -q '^LOCKED$' "$dir/child.log"; then break; fi
 if ! kill -0 "$child" 2>/dev/null; then cat "$dir/child.log"; exit 1; fi
 sleep .03
done
grep -q '^LOCKED$' "$dir/child.log" || { cat "$dir/child.log"; exit 1; }
psql -qX -v ON_ERROR_STOP=1 <<SQL
set role authenticated;
set test.uid='$a';
do \$\$
begin
 begin
   update expensesplits set amountowed=amountowed where expenseid='$e' and participantuserid='$a';
   raise exception 'Concurrent direct split mutation accepted';
 exception when lock_not_available then null; end;
end \$\$;
SQL
wait "$child"
echo 'Direct split NOWAIT against concurrent expense lock passed'
