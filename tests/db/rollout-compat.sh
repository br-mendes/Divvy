#!/usr/bin/env bash
# Isolated rehearsal only. Previous app source must be the exact published commit.
set -euo pipefail
cd "$(dirname "$0")/../.."
root=$PWD
baseline=$(realpath "${1:?Pass the exact b5b4e537ac2eba76fed6f81135e0eaa24465faf0 checkout}")
test "$(git -C "$baseline" rev-parse HEAD)" = b5b4e537ac2eba76fed6f81135e0eaa24465faf0
test -z "$(git -C "$baseline" status --porcelain --untracked-files=no)"
umask 077
unset PGHOSTADDR PGOPTIONS PGSERVICE PGSERVICEFILE PGPASSWORD PGSSLMODE
if ! command -v initdb >/dev/null; then export PATH="$(pg_config --bindir):$PATH"; fi
dir=$(mktemp -d)
trap 'pg_ctl -D "$dir/data" -m fast stop >/dev/null 2>&1 || true; rm -rf "$dir"' EXIT
export PGHOST=127.0.0.1 PGPORT=55536 PGUSER=divvy_local PGDATABASE=postgres PGPASSFILE="$dir/pgpass"
openssl rand -hex 32 >"$dir/password"
printf '127.0.0.1:%s:*:divvy_local:%s\n' "$PGPORT" "$(cat "$dir/password")" >"$PGPASSFILE"
initdb -D "$dir/data" -U "$PGUSER" --no-locale -E UTF8 -A scram-sha-256 --pwfile="$dir/password" >/dev/null
pg_ctl -D "$dir/data" -l "$dir/log" -o "-p $PGPORT -c listen_addresses=127.0.0.1 -c unix_socket_directories=''" start
createdb divvy_test
export PGDATABASE=divvy_test

# Reuse the exact integrated fixture's prior schema and migration sequence.
# Run stdin from the fixture directory so psql \ir resolves its paths.
(cd tests/db; awk '/^-- Install the seven/{exit}{print}' reconciled-finance-fixture.sql | psql -qX -v ON_ERROR_STOP=1)
g='00000000-0000-0000-0000-000000000010'
a='00000000-0000-0000-0000-000000000001'
b='00000000-0000-0000-0000-000000000002'
e='31000000-0000-0000-0000-000000000001'
psql -qX -v ON_ERROR_STOP=1 <<SQL
insert into divvy_members values('$g','$b','member');
insert into expenses(id,divvyid,paidbyuserid,amount,category,description,date,currency)
values('$e','$g','$b',20.01,'other','History','2026-12-20','BRL');
insert into expensesplits values('$e','$b',10),('$e','$a',10.01);
set role authenticated;
set test.uid='$a';
insert into divvy_settlement_payments(group_id,to_user_id,request_id,amount_cents,paid_on)
values('$g','$b',gen_random_uuid(),1001,current_date);
set test.uid='$b';
update divvy_settlement_payments set status='confirmed' where group_id='$g';
reset role;
do \$\$
begin
 if to_regprocedure('public.divvy_balance_snapshot(uuid,date,date,boolean)') is not null
 or to_regprocedure('public.divvy_expense_csv_snapshot(uuid,date,date)') is not null
 or to_regprocedure('public.divvy_leave_group(uuid)') is not null
 or to_regprocedure('public.divvy_read_expense_edit(uuid,uuid)') is not null
 or to_regprocedure('public.divvy_update_expense_revision(uuid,uuid,text,jsonb,jsonb)') is not null
 or to_regprocedure('public.divvy_redeem_invite_receipt(uuid,uuid)') is not null
 or exists(select from pg_attribute where attrelid='public.divvy_requests'::regclass
   and attname='receipt_verified' and not attisdropped)
 then raise exception 'Expected published schema to lack new contracts'; end if;
end \$\$;
SQL
old_read() {
  psql -qXAt -v ON_ERROR_STOP=1 <<SQL
set role authenticated;
set test.uid='$a';
select jsonb_build_object(
 'members',(select coalesce(jsonb_agg(jsonb_build_object('user_id',user_id,'role',role) order by user_id),'[]'::jsonb) from divvy_members where divvy_id='$g'),
 'expenses',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'amount',amount,'paidbyuserid',paidbyuserid,'currency',currency) order by id),'[]'::jsonb) from expenses where divvyid='$g'),
 'splits',(select coalesce(jsonb_agg(jsonb_build_object('expenseid',s.expenseid,'participantuserid',s.participantuserid,'amountowed',s.amountowed) order by s.participantuserid),'[]'::jsonb)
    from expensesplits s join expenses e on e.id=s.expenseid where e.divvyid='$g'),
 'confirmed',(select coalesce(jsonb_agg(jsonb_build_object('from_user_id',from_user_id,'to_user_id',to_user_id,'amount_cents',amount_cents)),'[]'::jsonb) from divvy_settlement_payments where group_id='$g' and status='confirmed'),
 'pendingCount',(select count(*) from divvy_settlement_payments where group_id='$g' and status='pending'),
 'profiles',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'fullname',fullname,'displayname',displayname)),'[]'::jsonb) from userprofiles where id='$a')
);
SQL
}
old_read >"$dir/old-before.json"
(cd tests/db; awk 'found{print} /^-- Install the seven/{found=1}' reconciled-finance-fixture.sql | psql -qX -v ON_ERROR_STOP=1)
psql -qX -v ON_ERROR_STOP=1 <<SQL
set role authenticated;
set test.uid='$b';
do \$\$
begin
 -- The old direct-delete implementation must not remove the active link.
 begin delete from divvy_members where divvy_id='$g' and user_id='$b';
 raise exception 'Old direct membership delete unexpectedly accepted';
 exception when insufficient_privilege then null; end;
 if not divvy_in_group('$g') then raise exception 'Old leave lost membership'; end if;
end \$\$;
set test.uid='$a';
do \$\$
begin
 -- The old edit RPC signature remains for create, not blind editing.
 begin perform divvy_save_expense('$g','$e','{"description":"rollback old edit"}',
 '[{"userid":"$a","amount_cents":1001},{"userid":"$b","amount_cents":1000}]');
 raise exception 'Old edit bypassed revision precondition';
 exception when sqlstate 'P1480' then null; end;
 if (select description from expenses where id='$e')<>'History' then raise exception 'Old edit altered history'; end if;
end \$\$;
set test.uid='$b';
do \$\$
begin
 if divvy_leave_group('$g')->>'departed'<>'true' then raise exception 'Eligible history exit failed'; end if;
 if divvy_read_expense_edit('$g','$e') is not null then raise exception 'Former member can read'; end if;
end \$\$;
SQL
old_read >"$dir/old-after.json"
psql -qXAt -v ON_ERROR_STOP=1 <<SQL >"$dir/new-after.json"
set role authenticated;
set test.uid='$a';
select divvy_balance_snapshot('$g',null,null,true);
SQL
node tests/db/rollout-compat-route.mjs "$baseline" "$dir/old-before.json" "$dir/old-after.json" "$dir/new-after.json"
echo 'Old direct leave denied, old blind edit denied, financial history and new route verified after rollout: PASS'
