#!/usr/bin/env bash
# Run only disposable local PostgreSQL; no caller credentials or data.
set -euo pipefail
cd "$(dirname "$0")/../.."
umask 077
unset PGHOSTADDR PGOPTIONS PGSERVICE PGSERVICEFILE PGPASSWORD PGSSLMODE
if ! command -v initdb >/dev/null; then export PATH="$(pg_config --bindir):$PATH"; fi
dir=$(mktemp -d)
trap 'pg_ctl -D "$dir/data" -m fast stop >/dev/null 2>&1 || true; rm -rf "$dir"' EXIT
export PGHOST=127.0.0.1 PGPORT=55529 PGUSER=divvy_local PGDATABASE=postgres PGPASSFILE="$dir/pgpass"
openssl rand -hex 32 >"$dir/password"
printf '127.0.0.1:%s:*:divvy_local:%s\n' "$PGPORT" "$(cat "$dir/password")" >"$PGPASSFILE"
initdb -D "$dir/data" -U "$PGUSER" --no-locale -E UTF8 -A scram-sha-256 --pwfile="$dir/password" >/dev/null
pg_ctl -D "$dir/data" -l "$dir/log" -o "-p $PGPORT -c listen_addresses=127.0.0.1 -c unix_socket_directories=''" start
createdb divvy_test
export PGDATABASE=divvy_test
psql -qX -v ON_ERROR_STOP=1 -f tests/db/member-departure-fixture.sql \
  -f supabase/migrations/20261225023000_member_departure_history.sql \
  -f supabase/migrations/20261225024500_expense_csv_snapshot.sql \
  -f tests/db/expense-csv-snapshot.sql
echo "CSV exact rows, bounds, access and historical departure/rejoin: PASS"

# A controlled competing update affects both ends of the sorted list.
# Old pagination receives mixed versions; the RPC's single statement cannot.
g=00000000-0000-0000-0000-000000000010
actor=00000000-0000-0000-0000-000000000001
day=2026-12-18
psql -qX -v ON_ERROR_STOP=1 <<SQL
insert into expenses(id,divvyid,paidbyuserid,amount,category,description,date,currency)
select ('25000000-0000-0000-0001-'||lpad(n::text,12,'0'))::uuid,'$g','$actor',1,'other','race '||n,'$day','BRL'
from generate_series(1,201) n;
-- Local test hook: pause the SELECT in RLS only when the explicit test setting
-- is present, after the statement's snapshot has been taken.
create function public.fixture_csv_pause() returns boolean language plpgsql volatile as \$\$
begin
 if current_setting('test.csv_pause',true)='yes' then
   perform pg_advisory_xact_lock(424212);
 end if;
 return true;
end \$\$;
create policy fixture_csv_pause on public.expenses as restrictive for select to authenticated
using(public.fixture_csv_pause());
SQL
query_value() {
  psql -qXAt -v ON_ERROR_STOP=1 -c "set role authenticated; select set_config('test.uid','$actor',false); $1;" | tail -1
}
old_page1=$(query_value "select sum(amount)*100 from (select amount from expenses where divvyid='$g' and date='$day' order by id limit 200)s")
test "$old_page1" = 20000.00

# Writer blocks the reader at the RLS test gate, then commits. The reader
# starts while uncommitted data are invisible and sees exactly 201 old rows.
psql -qX -v ON_ERROR_STOP=1 >"$dir/writer.log" 2>&1 <<SQL &
begin;
select pg_advisory_xact_lock(424212);
update expenses set amount=2 where divvyid='$g' and date='$day' and id in
('25000000-0000-0000-0001-000000000001','25000000-0000-0000-0001-000000000201');
\echo LOCKED
select pg_sleep(3);
commit;
SQL
writer=$!
for _ in $(seq 1 100); do
  grep -q '^LOCKED$' "$dir/writer.log" && break
  kill -0 "$writer" || { cat "$dir/writer.log"; exit 1; }
  sleep .03
done
grep -q '^LOCKED$' "$dir/writer.log"
PGAPPNAME=csv_snapshot_reader psql -qXAt -v ON_ERROR_STOP=1 >"$dir/reader.log" 2>&1 <<SQL &
set role authenticated;
select set_config('test.uid','$actor',false);
select set_config('test.csv_pause','yes',false);
select x->>'count', (select sum((j->>'amount')::numeric)*100 from jsonb_array_elements(x->'rows')j)
from public.divvy_expense_csv_snapshot('$g','$day','$day') x;
SQL
reader=$!
waiting=0
for _ in $(seq 1 100); do
  if test "$(psql -qXAt -c "select count(*) from pg_stat_activity where application_name='csv_snapshot_reader' and wait_event='advisory'")" = 1; then waiting=1; break; fi
  kill -0 "$reader" || { cat "$dir/reader.log"; exit 1; }
  sleep .03
done
test "$waiting" = 1
wait "$writer"; wait "$reader"
grep -qx '201|20100' "$dir/reader.log"
new_total=$(query_value "select (select sum((j->>'amount')::numeric)*100 from jsonb_array_elements(x->'rows')j) from public.divvy_expense_csv_snapshot('$g','$day','$day') x")
test "$new_total" = 20300
old_page2=$(query_value "select sum(amount)*100 from (select amount from expenses where divvyid='$g' and date='$day' order by id offset 200)s")
test "$old_page2" = 200.00
echo "CSV concurrency: old snapshot 20100, new snapshot 20300, paged mixed 20200 cents: PASS"

# Legacy schema probes in this same disposable database only. Verify prior
# timestamp full civil day (including final microsecond) and reject bounded timestamptz.
psql -qX -v ON_ERROR_STOP=1 <<SQL
drop policy fixture_csv_pause on public.expenses;
alter table public.expenses alter column date type timestamp without time zone using date::timestamp;
insert into expenses(divvyid,paidbyuserid,amount,category,description,date,currency)
values('$g','$actor',1,'other','midday','2026-12-14 12:00:00','BRL'),
('$g','$actor',1,'other','last microsecond','2026-12-14 23:59:59.999999','BRL'),
('$g','$actor',1,'other','outside next midnight','2026-12-15 00:00:00','BRL');
SQL
test "$(query_value "select divvy_expense_csv_snapshot('$g','2026-12-14','2026-12-14')->>'count'")" = 3
test "$(query_value "select x->'rows'->0->>'description'||'|'||(x->'rows'->2->>'date') from public.divvy_expense_csv_snapshot('$g','2026-12-14','2026-12-14') x")" = 'last microsecond|2026-12-14T00:00:00'
test "$(query_value "select divvy_expense_csv_snapshot('$g','2026-12-14','2026-12-15')->>'count'")" = 4
psql -qX -v ON_ERROR_STOP=1 <<SQL
alter table public.expenses alter column date type timestamp with time zone using date at time zone 'America/Sao_Paulo';
set time zone 'America/Sao_Paulo';
set role authenticated;
select set_config('test.uid','$actor',false);
do \$\$
begin
 begin perform public.divvy_expense_csv_snapshot('$g','2026-12-14','2026-12-14');
   raise exception 'Bounded timezone export accepted'; exception when sqlstate 'P1492' then null; end;
end \$\$;
SQL
# The earlier oversize fixture prevents unbounded export, so use other group.
test "$(psql -qXAt -v ON_ERROR_STOP=1 <<'SQL' | tail -1
set time zone 'America/Sao_Paulo';
set role authenticated;
select set_config('test.uid','00000000-0000-0000-0000-000000000003',false);
select public.divvy_expense_csv_snapshot('00000000-0000-0000-0000-000000000020',null,null)->'rows'->0->>'date';
SQL
)" = '2026-12-14T00:00:00-03:00'
echo "CSV legacy timestamp and timezone compatibility: PASS"
