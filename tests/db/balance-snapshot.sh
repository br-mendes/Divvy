#!/usr/bin/env bash
# Synthetic isolated DB, never uses caller DB, credentials or remote services.
set -euo pipefail
cd "$(dirname "$0")/../.."
umask 077
unset PGHOSTADDR PGOPTIONS PGSERVICE PGSERVICEFILE PGPASSWORD PGSSLMODE
if ! command -v initdb >/dev/null; then export PATH="$(pg_config --bindir):$PATH"; fi
dir=$(mktemp -d)
child=''
reader=''
cleanup(){
  if [[ -n $child ]]; then kill "$child" 2>/dev/null || true; wait "$child" 2>/dev/null || true; fi
  if [[ -n $reader ]]; then kill "$reader" 2>/dev/null || true; wait "$reader" 2>/dev/null || true; fi
  pg_ctl -D "$dir/data" -m fast stop >/dev/null 2>&1 || true
  rm -rf "$dir"
}
trap cleanup EXIT
export PGHOST=127.0.0.1 PGPORT=55524 PGUSER=divvy_local PGDATABASE=postgres PGPASSFILE="$dir/pgpass"
openssl rand -hex 32 >"$dir/password"
printf '127.0.0.1:%s:*:divvy_local:%s\n' "$PGPORT" "$(cat "$dir/password")" >"$PGPASSFILE"
initdb -D "$dir/data" -U "$PGUSER" --no-locale -E UTF8 -A scram-sha-256 --pwfile="$dir/password" >/dev/null
pg_ctl -D "$dir/data" -l "$dir/log" -o "-p $PGPORT -c listen_addresses=127.0.0.1 -c unix_socket_directories=''" start
createdb divvy_test
export PGDATABASE=divvy_test
psql -qX -v ON_ERROR_STOP=1 -f tests/db/member-departure-fixture.sql \
  -f supabase/migrations/20261225023000_member_departure_history.sql \
  -f supabase/migrations/20261225024000_balance_snapshot.sql -f tests/db/balance-snapshot.sql
psql -qX -v ON_ERROR_STOP=1 -f tests/db/balance-snapshot-date-types.sql
echo 'Balance snapshot: exact scope, exit/rejoin, dates, payment exclusion, RLS and all caps passed'

# The fixture-only SELECT policy pauses the reader at the split phase. The
# writer commits updated expense+split after that reader started, so an
# implementation using fresh snapshots internally would read 99.99/101.99.
# The production function is not redefined for this test.
psql -qX -v ON_ERROR_STOP=1 <<'SQL'
create function public.balance_fixture_wait() returns boolean language plpgsql volatile as $$
begin
 if current_setting('application_name')='balance-reader' then
   perform pg_advisory_xact_lock(250240);
 end if;
 return true;
end $$;
create policy balance_fixture_wait_policy on expensesplits as restrictive for select to authenticated
 using(public.balance_fixture_wait());
SQL
PGAPPNAME=balance-writer psql -qXAt -v ON_ERROR_STOP=1 >"$dir/writer.log" 2>&1 <<'SQL' &
begin;
select pg_advisory_xact_lock(250240);
update expenses set amount=101.99 where divvyid='00000000-0000-0000-0000-000000000020';
update expensesplits set amountowed=101.99 where expenseid in(select id from expenses where divvyid='00000000-0000-0000-0000-000000000020');
\echo LOCKED
do $$
declare seen boolean:=false;
begin
 for _i in 1..200 loop
   perform pg_stat_clear_snapshot();
   if exists(select from pg_stat_activity where application_name='balance-reader' and wait_event='advisory') then
     seen:=true; exit;
   end if;
   perform pg_sleep(0.05);
 end loop;
 if not seen then raise exception 'Reader did not reach split barrier'; end if;
end $$;
\echo READER_WAIT_SEEN
commit;
SQL
child=$!
for _ in $(seq 1 100); do
 if grep -q '^LOCKED$' "$dir/writer.log"; then break; fi
 if ! kill -0 "$child" 2>/dev/null; then cat "$dir/writer.log"; exit 1; fi
 sleep .03
done
grep -q '^LOCKED$' "$dir/writer.log"
PGAPPNAME=balance-reader psql -qXAt -v ON_ERROR_STOP=1 >"$dir/reader.log" 2>&1 <<'SQL' &
set role authenticated;
select set_config('test.uid','00000000-0000-0000-0000-000000000003',false);
select (x->'expenses'->0->>'amount')||'/'||(x->'splits'->0->>'amountowed')
from public.divvy_balance_snapshot('00000000-0000-0000-0000-000000000020',null,null,false) x;
SQL
reader=$!
if ! wait "$child"; then cat "$dir/writer.log"; exit 1; fi; child=''
grep -qx READER_WAIT_SEEN "$dir/writer.log"
if ! wait "$reader"; then cat "$dir/reader.log"; exit 1; fi; reader=''
grep -qx '99.99/99.99' "$dir/reader.log"
psql -qXAt -v ON_ERROR_STOP=1 <<'SQL' >"$dir/after.log"
set role authenticated;
select set_config('test.uid','00000000-0000-0000-0000-000000000003',false);
select (x->'expenses'->0->>'amount')||'/'||(x->'splits'->0->>'amountowed')
from public.divvy_balance_snapshot('00000000-0000-0000-0000-000000000020',null,null,false) x;
SQL
grep -qx '101.99/101.99' "$dir/after.log"
echo 'Concurrent balance read: old 99.99/99.99, fresh 101.99/101.99; reader waited during split phase'
