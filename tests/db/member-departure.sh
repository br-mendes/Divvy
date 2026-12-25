#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
umask 077
unset PGHOSTADDR PGOPTIONS PGSERVICE PGSERVICEFILE PGPASSWORD PGSSLMODE
if ! command -v initdb >/dev/null; then export PATH="$(pg_config --bindir):$PATH"; fi
dir=$(mktemp -d)
trap 'pg_ctl -D "$dir/data" -m fast stop >/dev/null 2>&1 || true; rm -rf "$dir"' EXIT
export PGHOST=127.0.0.1 PGPORT=55519 PGUSER=divvy_local PGDATABASE=postgres PGPASSFILE="$dir/pgpass"
openssl rand -hex 32 >"$dir/password"
printf '127.0.0.1:%s:*:divvy_local:%s\n' "$PGPORT" "$(cat "$dir/password")" >"$PGPASSFILE"
initdb -D "$dir/data" -U "$PGUSER" --no-locale -E UTF8 -A scram-sha-256 --pwfile="$dir/password" >/dev/null
pg_ctl -D "$dir/data" -l "$dir/log" -o "-p $PGPORT -c listen_addresses=127.0.0.1 -c unix_socket_directories=''" start
createdb divvy_test
export PGDATABASE=divvy_test
psql -qX -v ON_ERROR_STOP=1 -f tests/db/member-departure-fixture.sql
migration=supabase/migrations/20261225023000_member_departure_history.sql
# Synthetic incompatible schema variants must fail transactionally without
# any partial new table. No real legacy table is modified.
reject_schema() {
  local expected="$1"
  if psql -qX -v ON_ERROR_STOP=1 -f "$migration" >"$dir/preflight.log" 2>&1; then
    echo 'Incompatible schema accepted' >&2; exit 1
  fi
  grep -F "$expected" "$dir/preflight.log"
  test "$(psql -qXAt -c "select to_regclass('public.divvy_member_history') is null")" = t
}
psql -qX -v ON_ERROR_STOP=1 -c 'create table public.recurring_expenses(id uuid)'
reject_schema 'Review or retire legacy financial tables'
psql -qX -v ON_ERROR_STOP=1 -c 'drop table public.recurring_expenses; create table public.requests(id uuid)'
reject_schema 'Review legacy request relation'
psql -qX -v ON_ERROR_STOP=1 -c 'drop table public.requests; create table public.fixture_destructive_fk(divvy_id uuid,user_id uuid, foreign key(divvy_id,user_id) references public.divvy_members(divvy_id,user_id) on delete cascade)'
reject_schema 'Review destructive foreign key'
psql -qX -v ON_ERROR_STOP=1 -c 'drop table public.fixture_destructive_fk; alter table public.expense_attachments disable row level security'
reject_schema 'Expected existing financial RLS'
psql -qX -v ON_ERROR_STOP=1 -c 'alter table public.expense_attachments enable row level security'
psql -qX -v ON_ERROR_STOP=1 -f "$migration" -f tests/db/member-departure.sql
echo 'Historical member departure checks passed'
# Writer-first and departure-first in different real transactions. Exact
# lock conflict is required, not a timeout or zero-row success.
wait_ready() {
  for _ in $(seq 1 100); do
    if grep -q '^LOCKED$' "$dir/child.log"; then return; fi
    if ! kill -0 "$child" 2>/dev/null; then cat "$dir/child.log"; return 1; fi
    sleep .03
  done
  cat "$dir/child.log"; return 1
}
psql -qX -v ON_ERROR_STOP=1 >"$dir/child.log" 2>&1 <<'SQL' &
begin;
set local role authenticated;
select set_config('test.uid','00000000-0000-0000-0000-000000000003',true);
insert into public.divvy_settlement_payments(group_id,to_user_id,request_id,amount_cents,paid_on)
values('00000000-0000-0000-0000-000000000020','00000000-0000-0000-0000-000000000002',gen_random_uuid(),100,current_date);
\echo LOCKED
select pg_sleep(2);
rollback;
SQL
child=$!; wait_ready
psql -qX -v ON_ERROR_STOP=1 <<'SQL'
set role authenticated;
select set_config('test.uid','00000000-0000-0000-0000-000000000002',false);
do $$
begin
 begin perform public.divvy_leave_group('00000000-0000-0000-0000-000000000020');
 raise exception 'Departure did not fail during writer'; exception when lock_not_available then null; end;
 if public.divvy_leave_group_status('00000000-0000-0000-0000-000000000020')->>'state'<>'eligible'
 then raise exception 'Failed leave changed own membership'; end if;
end $$;
SQL
wait "$child"
# Seed a valid independent invitation while B is active, and an expense with
# only the continuing owner. Existing writer locks must not block this setup.
invite=$(psql -qXAt -v ON_ERROR_STOP=1 <<'SQL' | tail -1
insert into public.expenses(id,divvyid,paidbyuserid,amount,category,description,date,currency)
values('25000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000020',
 '00000000-0000-0000-0000-000000000003',1,'other','independent',current_date,'BRL');
insert into public.expensesplits values('25000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000003',1);
insert into public.divvies(id,creatorid,name) values('25000000-0000-0000-0000-000000000099','00000000-0000-0000-0000-000000000001','Independent');
set role authenticated;
select set_config('test.uid','00000000-0000-0000-0000-000000000003',false);
select public.divvy_invite('00000000-0000-0000-0000-000000000020','test2@example.invalid');
SQL
)
psql -qX -v ON_ERROR_STOP=1 >"$dir/child.log" 2>&1 <<'SQL' &
begin;
set local role authenticated;
select set_config('test.uid','00000000-0000-0000-0000-000000000002',true);
select public.divvy_leave_group('00000000-0000-0000-0000-000000000020');
\echo LOCKED
select pg_sleep(3);
commit;
SQL
child=$!; wait_ready
psql -qX -v ON_ERROR_STOP=1 -v invite="$invite" <<'SQL'
select set_config('test.invite', :'invite', false);
do $$
declare g constant uuid:='00000000-0000-0000-0000-000000000020';
 a constant uuid:='00000000-0000-0000-0000-000000000001';
 b constant uuid:='00000000-0000-0000-0000-000000000002';
 c constant uuid:='00000000-0000-0000-0000-000000000003';
 e constant uuid:='25000000-0000-0000-0000-000000000002';
begin
 -- Every canonical financial source + roster insertion must share the lock.
 begin insert into expenses(divvyid,paidbyuserid,amount,category,description,date,currency)
   values(g,c,1,'other','conflict',current_date,'BRL');
   raise exception 'Expense raced leave'; exception when lock_not_available then null; end;
 begin insert into expensesplits values(e,b,0); raise exception 'Split raced leave';
   exception when lock_not_available then null; end;
 begin insert into divvy_settlement_payments(group_id,from_user_id,to_user_id,request_id,amount_cents,paid_on)
   values(g,c,b,gen_random_uuid(),100,current_date);
   raise exception 'Payment raced leave'; exception when lock_not_available then null; end;
 begin insert into divvy_expense_schedules(group_id,owner_id,description,category,amount_cents,participant_ids,frequency,every,start_on)
   values(g,c,'conflict','other',100,array[b,c],'monthly',1,current_date+1);
   raise exception 'Schedule raced leave'; exception when lock_not_available then null; end;
 begin insert into divvy_requests(divvyid,type,requested_by,target_userid) values(g,'remove_member',c,b);
   raise exception 'Request raced leave'; exception when lock_not_available then null; end;
 begin insert into payments(divvyid,from_userid,to_userid) values(g,c,b);
   raise exception 'Manual payment raced leave'; exception when lock_not_available then null; end;
 begin insert into transactions(divvyid,fromuserid,touserid) values(g,c,b);
   raise exception 'Transaction raced leave'; exception when lock_not_available then null; end;
 begin insert into divvy_members values(g,a,'member'); raise exception 'Membership raced leave';
   exception when lock_not_available then null; end;
 set local role authenticated; perform set_config('test.uid',b::text,true);
 begin perform public.divvy_redeem(current_setting('test.invite')::uuid);
   raise exception 'Rejoin raced leave'; exception when lock_not_available then null; end;
 reset role; perform set_config('test.uid','',true);
 -- Distinct group remains usable.
 insert into expenses(divvyid,paidbyuserid,amount,category,description,date,currency)
 values('25000000-0000-0000-0000-000000000099',a,1,'other','independent writer',current_date+1,'BRL');
end $$;
SQL
wait "$child"
psql -qX -v ON_ERROR_STOP=1 -v invite="$invite" <<'SQL'
select set_config('test.invite', :'invite', false);
do $$
declare g constant uuid:='00000000-0000-0000-0000-000000000020';
 b constant uuid:='00000000-0000-0000-0000-000000000002';
 c constant uuid:='00000000-0000-0000-0000-000000000003';
 e constant uuid:='25000000-0000-0000-0000-000000000002';
begin
 if exists(select from divvy_members where divvy_id=g and user_id=b) or
    exists(select from divvymembers where divvyid=g and userid=b) or
    not exists(select from divvy_member_history where divvy_id=g and user_id=b) then
   raise exception 'Departure state or mirror wrong'; end if;
 begin insert into expensesplits values(e,b,0); raise exception 'Former participant write accepted';
   exception when insufficient_privilege then null; end;
 begin insert into divvy_settlement_payments(group_id,from_user_id,to_user_id,request_id,amount_cents,paid_on)
 values(g,c,b,gen_random_uuid(),100,current_date); raise exception 'Former recipient write accepted';
   exception when insufficient_privilege then null; end;
 set local role authenticated; perform set_config('test.uid',b::text,true);
 if divvy_leave_group_status(g)->>'state'<>'left' then raise exception 'Missing reconciliation receipt'; end if;
 if divvy_redeem(current_setting('test.invite')::uuid) is distinct from g then raise exception 'Rejoin retry failed'; end if;
 if not divvy_in_group(g) or divvy_leave_group_status(g)->>'state'<>'eligible' then raise exception 'Active rejoin lost'; end if;
end $$;
SQL
echo 'Two-session departure, writer and rejoin lock-order checks passed'
