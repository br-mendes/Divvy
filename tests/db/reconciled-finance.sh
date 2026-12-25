#!/usr/bin/env bash
# Isolated synthetic database only; never uses caller credentials or data.
set -euo pipefail
cd "$(dirname "$0")/../.."
umask 077
unset PGHOSTADDR PGOPTIONS PGSERVICE PGSERVICEFILE PGPASSWORD PGSSLMODE
if ! command -v initdb >/dev/null; then export PATH="$(pg_config --bindir):$PATH"; fi
dir=$(mktemp -d)
child=''
cleanup(){
  if [[ -n $child ]]; then kill "$child" 2>/dev/null || true; wait "$child" 2>/dev/null || true; fi
  pg_ctl -D "$dir/data" -m fast stop >/dev/null 2>&1 || true
  rm -rf "$dir"
}
trap cleanup EXIT
export PGHOST=127.0.0.1 PGPORT=55531 PGUSER=divvy_local PGDATABASE=postgres PGPASSFILE="$dir/pgpass"
openssl rand -hex 32 >"$dir/password"
printf '127.0.0.1:%s:*:divvy_local:%s\n' "$PGPORT" "$(cat "$dir/password")" >"$PGPASSFILE"
initdb -D "$dir/data" -U "$PGUSER" --no-locale -E UTF8 -A scram-sha-256 --pwfile="$dir/password" >/dev/null
pg_ctl -D "$dir/data" -l "$dir/log" -o "-p $PGPORT -c listen_addresses=127.0.0.1 -c unix_socket_directories=''" start
createdb divvy_test
export PGDATABASE=divvy_test
psql -qX -v ON_ERROR_STOP=1 -f tests/db/reconciled-finance-fixture.sql -f tests/db/reconciled-finance.sql
g='00000000-0000-0000-0000-000000000020'
e='30500000-0000-0000-0000-000000000020'
b='00000000-0000-0000-0000-000000000002'
c='00000000-0000-0000-0000-000000000003'
rev=$(psql -qXAt -v ON_ERROR_STOP=1 -c "select revision from expenses where id='$e'")
psql -qX -v ON_ERROR_STOP=1 >"$dir/child.log" 2>&1 <<SQL &
begin;
set local role authenticated;
set local test.uid='$c';
select divvy_update_expense_revision('$g','$e','$rev','{"cents":10101}','[{"userid":"$c","amount_cents":10101}]');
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
psql -qX -v ON_ERROR_STOP=1 <<SQL
set role authenticated;
set test.uid='$b';
do \$\$
begin
 begin perform divvy_leave_group('$g'); raise exception 'Departure raced committed-writer lock';
 exception when lock_not_available then null; end;
 if divvy_balance_snapshot('$g',null,null,true)#>>'{expenses,0,amount}'<>'10'
 or divvy_expense_csv_snapshot('$g',null,null)#>>'{rows,0,amount}'<>'10'
 then raise exception 'Uncommitted amount visible'; end if;
end \$\$;
SQL
wait "$child"; child=''
psql -qX -v ON_ERROR_STOP=1 <<SQL
set role authenticated;
set test.uid='$b';
do \$\$
begin
 if divvy_balance_snapshot('$g',null,null,true)#>>'{expenses,0,amount}'<>'101.01'
 or divvy_expense_csv_snapshot('$g',null,null)#>>'{rows,0,amount}'<>'101.01'
 then raise exception 'Committed CAS write not reconciled'; end if;
 if divvy_leave_group('$g')->>'departed'<>'true' then raise exception 'Eligible member failed after writer commit'; end if;
 if divvy_in_group('$g') then raise exception 'Former member retained canonical access'; end if;
end \$\$;
set test.uid='$c';
do \$\$
begin
 if divvy_balance_snapshot('$g',null,null,true)#>>'{expenses,0,amount}'<>'101.01'
 or divvy_balance_snapshot('$g',null,null,true)#>>'{splits,0,amountowed}'<>'101.01'
 or divvy_expense_csv_snapshot('$g',null,null)#>>'{rows,0,amount}'<>'101.01'
 then raise exception 'Remaining member lost committed snapshot'; end if;
end \$\$;
SQL
echo 'Combined CAS/exit concurrency: old snapshot, NOWAIT denial, committed exact 10101 cents and later departure: PASS'
# Reverse lock order: a committed rejoin restores only active membership;
# the next departure wins the parent lock, so a concurrent writer must not
# bypass it even when editing an expense that does not reference the leaver.
token=$(psql -qXAt -v ON_ERROR_STOP=1 <<SQL | tail -1
set role authenticated;
set test.uid='$c';
select divvy_issue_invite_receipt('$g','test2@example.invalid')->>'token';
SQL
)
psql -qX -v ON_ERROR_STOP=1 <<SQL
set role authenticated;
set test.uid='$b';
select divvy_redeem_invite_receipt('$token','$g');
SQL
rev=$(psql -qXAt -v ON_ERROR_STOP=1 -c "select revision from expenses where id='$e'")
psql -qX -v ON_ERROR_STOP=1 >"$dir/child.log" 2>&1 <<SQL &
begin;
set local role authenticated;
set local test.uid='$b';
select divvy_leave_group('$g');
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
psql -qX -v ON_ERROR_STOP=1 <<SQL
set role authenticated;
set test.uid='$c';
do \$\$
begin
 begin
   perform divvy_update_expense_revision('$g','$e','$rev','{"cents":1000}','[{"userid":"$c","amount_cents":1000}]');
   raise exception 'Writer bypassed departure-first lock';
 exception when lock_not_available then null; end;
 if divvy_read_expense_edit('$g','$e')#>>'{expense,revision}'<>'$rev'
 or divvy_balance_snapshot('$g',null,null,true)#>>'{expenses,0,amount}'<>'101.01'
 then raise exception 'Rejected write changed committed revision or balance'; end if;
end \$\$;
SQL
wait "$child"; child=''
psql -qX -v ON_ERROR_STOP=1 <<SQL
set role authenticated;
set test.uid='$c';
do \$\$
begin
 if (select count(*) from divvy_member_history where divvy_id='$g' and user_id='$b')<>1
 then raise exception 'Repeated departure duplicated history'; end if;
 if exists(select from divvy_members where divvy_id='$g' and user_id='$b')
 or divvy_expense_csv_snapshot('$g',null,null)#>>'{rows,0,amount}'<>'101.01'
 then raise exception 'Departure-first changed finance or retained membership'; end if;
end \$\$;
SQL
echo 'Combined reverse-order concurrency: departure wins, writer NOWAIT, revision and historical identity preserved: PASS'
