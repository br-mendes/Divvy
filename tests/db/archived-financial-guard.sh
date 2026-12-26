#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
umask 077
unset PGHOSTADDR PGOPTIONS PGSERVICE PGSERVICEFILE PGPASSWORD PGSSLMODE
if ! command -v initdb >/dev/null; then export PATH="$(pg_config --bindir):$PATH"; fi
dir=$(mktemp -d)
trap 'pg_ctl -D "$dir/data" -m fast stop >/dev/null 2>&1 || true; rm -rf "$dir"' EXIT
export PGHOST=127.0.0.1 PGPORT=55541 PGUSER=divvy_local PGDATABASE=postgres PGPASSFILE="$dir/pgpass"
openssl rand -hex 32 >"$dir/password"
printf '127.0.0.1:%s:*:divvy_local:%s\n' "$PGPORT" "$(cat "$dir/password")" >"$PGPASSFILE"
initdb -D "$dir/data" -U "$PGUSER" --no-locale -E UTF8 -A scram-sha-256 --pwfile="$dir/password" >/dev/null
pg_ctl -D "$dir/data" -l "$dir/log" -o "-p $PGPORT -c listen_addresses=127.0.0.1 -c unix_socket_directories=''" start
createdb divvy_test
export PGDATABASE=divvy_test
psql -qX -v ON_ERROR_STOP=1 -f tests/db/member-departure-fixture.sql \
  -f supabase/migrations/20261225023000_member_departure_history.sql
if [[ ${1:-} != --baseline && ${1:-} != --baseline-race ]]; then
  psql -qX -v ON_ERROR_STOP=1 -f supabase/migrations/20261225025000_guard_archived_financial.sql
fi
psql -qX -v ON_ERROR_STOP=1 -f tests/db/archived-financial-guard-fixture.sql
# The baseline diagnostic intentionally fails on the first archived mutation.
if [[ ${1:-} != --baseline-race ]]; then
  psql -qX -v ON_ERROR_STOP=1 -f tests/db/archived-financial-guard.sql
  echo 'Archived financial DML, RPC and read checks passed'
fi
# The test-only early trigger pauses a writer *after* its original statement
# snapshot and before the actual archive/departure guard. Parent archive can
# commit in between: a stale RLS snapshot must not authorize changing history.
psql -qX -v ON_ERROR_STOP=1 <<'SQL'
create function public.fixture_pause_schedule() returns trigger
language plpgsql set search_path='' as $$
begin
 perform pg_advisory_xact_lock(26000001);
 return new;
end;
$$;
create trigger a_fixture_pause_schedule before update on public.divvy_expense_schedules
for each row execute function public.fixture_pause_schedule();
SQL
wait_ready() {
  for _ in $(seq 1 150); do
    if grep -q '^LOCKED$' "$dir/child.log"; then return; fi
    if ! kill -0 "$child" 2>/dev/null; then cat "$dir/child.log"; return 1; fi
    sleep .03
  done
  cat "$dir/child.log"; return 1
}
psql -qX -v ON_ERROR_STOP=1 >"$dir/child.log" 2>&1 <<'SQL' &
begin;
select pg_advisory_xact_lock(26000001);
\echo LOCKED
do $$
begin
 for i in 1..150 loop
   perform pg_stat_clear_snapshot();
   exit when exists(select 1 from pg_stat_activity where application_name='divvy-archive-race-writer'
                    and wait_event_type='Lock' and wait_event='advisory');
   if i=150 then raise exception 'Writer did not pause at race point'; end if;
   perform pg_sleep(.03);
 end loop;
end $$;
update divvies set is_fixed=false,isarchived=true,endedat=statement_timestamp() at time zone 'UTC'
where id='00000000-0000-0000-0000-000000000010';
commit;
SQL
child=$!; wait_ready
PGAPPNAME=divvy-archive-race-writer psql -qX -v ON_ERROR_STOP=1 <<'SQL'
set role authenticated;
select set_config('test.uid','00000000-0000-0000-0000-000000000001',false);
do $$
begin
 begin
   update divvy_expense_schedules set active=false where id='26000000-0000-0000-0000-000000000003';
   if not found then raise exception 'Unexpected zero-row pause' using errcode='XX000'; end if;
   raise exception 'Stale authorized pause changed archived schedule' using errcode='XX000';
 exception when insufficient_privilege then null; end;
end $$;
SQL
wait "$child"
psql -qX -v ON_ERROR_STOP=1 <<'SQL'
drop trigger a_fixture_pause_schedule on public.divvy_expense_schedules;
drop function public.fixture_pause_schedule();
set role authenticated;
select set_config('test.uid','00000000-0000-0000-0000-000000000001',false);
do $$
begin
 if not exists(select from divvy_expense_schedules where id='26000000-0000-0000-0000-000000000003' and active)
   or (select count(*) from divvy_project_recurrences('00000000-0000-0000-0000-000000000010',true))<>24
   or (select sum(amount_cents) from divvy_project_recurrences('00000000-0000-0000-0000-000000000010',true))<>12012
 then raise exception 'Archived projection altered despite pause denial'; end if;
end $$;
SQL
echo 'Stale snapshot across committed archive: exact 24 rows / 12012 cents preserved'
# Archive-first and writer-first real lock conflicts; never count a timeout
# of the wrong operation, zero affected rows or unexpected SQLSTATE as PASS.
psql -qX -v ON_ERROR_STOP=1 -c "update divvies set isarchived=false,is_fixed=true where id='00000000-0000-0000-0000-000000000010'"
psql -qX -v ON_ERROR_STOP=1 >"$dir/child.log" 2>&1 <<'SQL' &
begin;
update divvies set isarchived=true,is_fixed=false,endedat=statement_timestamp() at time zone 'UTC'
where id='00000000-0000-0000-0000-000000000010';
\echo LOCKED
select pg_sleep(3);
commit;
SQL
child=$!; wait_ready
psql -qX -v ON_ERROR_STOP=1 <<'SQL'
do $$
declare g constant uuid:='00000000-0000-0000-0000-000000000010';
 a constant uuid:='00000000-0000-0000-0000-000000000001';
 e constant uuid:='26000000-0000-0000-0000-000000000001';
 s constant uuid:='26000000-0000-0000-0000-000000000003';
begin
 begin insert into divvy_periods(divvyid,period_from,period_to,status) values(g,'2021-02-01','2021-02-28','open');
   raise exception 'Empty period raced archive'; exception when lock_not_available then null; end;
 set local role authenticated; perform set_config('test.uid',a::text,true);
 begin update divvy_expense_schedules set active=false where id=s;
   raise exception 'Pause raced archive'; exception when lock_not_available then null; end;
 reset role; perform set_config('test.uid','',true);
 insert into divvy_periods(divvyid,period_from,period_to,status)
   values('00000000-0000-0000-0000-000000000020','2021-02-01','2021-02-28','open');
end $$;
SQL
wait "$child"
psql -qX -v ON_ERROR_STOP=1 -c "update divvies set isarchived=false,is_fixed=true where id='00000000-0000-0000-0000-000000000010'"
# The existing closure validator acquires table-wide SHARE locks on expenses
# and splits; reproduce the conflicting parent row lock alone to exercise the
# writers' own NOWAIT guards rather than letting an earlier table lock win.
psql -qX -v ON_ERROR_STOP=1 >"$dir/child.log" 2>&1 <<'SQL' &
begin;
select 1 from divvies where id='00000000-0000-0000-0000-000000000010' for update;
\echo LOCKED
select pg_sleep(2);
rollback;
SQL
child=$!; wait_ready
psql -qX -v ON_ERROR_STOP=1 <<'SQL'
do $$
declare g constant uuid:='00000000-0000-0000-0000-000000000010';
 a constant uuid:='00000000-0000-0000-0000-000000000001';
 e constant uuid:='26000000-0000-0000-0000-000000000001';
begin
 begin insert into expenses(divvyid,paidbyuserid,amount,category,description,date,currency)
   values(g,a,1,'other','conflict',current_date,'BRL');
   raise exception 'Expense bypassed parent lock'; exception when lock_not_available then null; end;
 begin update expensesplits set amountowed=11 where expenseid=e;
   raise exception 'Split bypassed parent lock'; exception when lock_not_available then null; end;
 insert into expenses(divvyid,paidbyuserid,amount,category,description,date,currency)
   values('00000000-0000-0000-0000-000000000020','00000000-0000-0000-0000-000000000003',1,
   'other','independent',current_date,'BRL');
end $$;
SQL
wait "$child"
psql -qX -v ON_ERROR_STOP=1 >"$dir/child.log" 2>&1 <<'SQL' &
begin;
set local role authenticated;
select set_config('test.uid','00000000-0000-0000-0000-000000000001',true);
update divvy_expense_schedules set active=false where id='26000000-0000-0000-0000-000000000003';
\echo LOCKED
select pg_sleep(2);
rollback;
SQL
child=$!; wait_ready
psql -qX -v ON_ERROR_STOP=1 <<'SQL'
set lock_timeout='500ms';
do $$
begin
 begin update divvies set isarchived=true,is_fixed=false,endedat=statement_timestamp() at time zone 'UTC'
   where id='00000000-0000-0000-0000-000000000010';
   raise exception 'Archive raced writer'; exception when lock_not_available then null; end;
 if exists(select from divvies where id='00000000-0000-0000-0000-000000000010' and isarchived)
 then raise exception 'Rejected archive changed status'; end if;
end $$;
SQL
wait "$child"
psql -qX -v ON_ERROR_STOP=1 <<'SQL'
update divvies set isarchived=true,is_fixed=false,endedat=statement_timestamp() at time zone 'UTC'
where id='00000000-0000-0000-0000-000000000010';
set role authenticated;
select set_config('test.uid','00000000-0000-0000-0000-000000000001',false);
do $$
begin
 if not exists(select from divvy_expense_schedules where id='26000000-0000-0000-0000-000000000003' and active)
   or (select count(*) from divvy_project_recurrences('00000000-0000-0000-0000-000000000010',true))<>24
   or (select sum(amount_cents) from divvy_project_recurrences('00000000-0000-0000-0000-000000000010',true))<>12012
 then raise exception 'Retry archive lost projection'; end if;
end $$;
SQL
echo 'Two-session archive/writer lock order and independent group checks passed'
