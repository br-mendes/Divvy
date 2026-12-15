#!/usr/bin/env bash
# Use only the disposable cluster created by tests/db/run.sh.
set -euo pipefail
[[ ${PGHOST:-} == 127.0.0.1 && ${PGPORT:-} == 55483 && ${PGDATABASE:-} == divvy_test && ${PGUSER:-} == divvy_local ]]
psql -X -v ON_ERROR_STOP=1 -f supabase/migrations/20261215190100_expense_create_idempotency.sql
tmp=$(mktemp -d)
child=''
cleanup() { if [[ -n $child ]]; then kill "$child" 2>/dev/null || true; wait "$child" 2>/dev/null || true; fi; rm -rf "$tmp"; }
trap cleanup EXIT
db() { psql -X -qAt -v ON_ERROR_STOP=1 "$@"; }
one=00000000-0000-0000-0000-000000000001
two=00000000-0000-0000-0000-000000000002
a=14700000-0000-0000-0000-000000000001
b=14700000-0000-0000-0000-000000000002
key=14700000-0000-0000-0000-000000000003

db <<SQL
insert into public.divvies(id,creatorid,name) values ('$a','$one','Synthetic A'), ('$b','$one','Synthetic B');
insert into public.divvy_members(divvy_id,user_id,role) values ('$a','$one','owner'), ('$b','$one','owner'), ('$a','$two','member') on conflict (divvy_id,user_id) do nothing;
SQL

fields='{"cents":10001,"category":"food","description":"Synthetic idempotency","date":"2026-12-15"}'
create="select public.divvy_create_expense_once(:'group', :'key', :'fields',
    jsonb_build_array(jsonb_build_object('userid', :'other', 'amount_cents', 5001),
                      jsonb_build_object('userid', :'actor', 'amount_cents', 5000)));"
as_user() {
  local group="$1" actor="$2" other="${3:-$2}"
  db -v group="$group" -v key="$key" -v actor="$actor" -v other="$other" -v fields="$fields"
}

{
  echo 'begin; set local role authenticated;'
  echo "set local test.uid='$one';"
  echo "$create"
  echo '\echo DIVVY_FIRST_INSERTED'
  echo 'select pg_sleep(2); commit;'
} | as_user "$a" "$one" "$two" >"$tmp/first" 2>&1 &
child=$!
for _ in $(seq 1 100); do
  if grep -q '^DIVVY_FIRST_INSERTED$' "$tmp/first"; then break; fi
  if ! kill -0 "$child" 2>/dev/null; then cat "$tmp/first"; exit 1; fi
  sleep .03
done
grep -q '^DIVVY_FIRST_INSERTED$' "$tmp/first" || { cat "$tmp/first"; exit 1; }

# Starts while the first transaction holds the uniqueness claim; row order may differ.
retry_sql="set role authenticated; set test.uid='$one';
select public.divvy_create_expense_once(:'group', :'key', :'fields',
    jsonb_build_array(jsonb_build_object('userid', :'actor', 'amount_cents', 5000),
                      jsonb_build_object('userid', :'other', 'amount_cents', 5001)));"
retry=$(as_user "$a" "$one" "$two" <<<"$retry_sql")
wait "$child"
child=''
first=$(head -n 1 "$tmp/first")
test "$first" = "$retry"
test "$(db -c "select count(*) from public.expenses where divvyid='$a'")" = 1
test "$(db -c "select string_agg(s.amountowed::text,',' order by s.amountowed) from public.expensesplits s join public.expenses e on e.id=s.expenseid where e.divvyid='$a'")" = 50.00,50.01

# The same key is independent for another authorized person and another authorized group.
create_single="select public.divvy_create_expense_once(:'group', :'key', :'fields',
    jsonb_build_array(jsonb_build_object('userid', :'actor', 'amount_cents', 10001)));"
other_actor=$(as_user "$a" "$two" <<<"set role authenticated; set test.uid='$two'; $create_single")
other_group=$(as_user "$b" "$one" <<<"set role authenticated; set test.uid='$one'; $create_single")
test "$other_actor" != "$first"
test "$other_group" != "$first"
test "$(db -c "select count(*) from public.expenses where divvyid in ('$a','$b')")" = 3
test "$(db -c "select has_function_privilege('anon','public.divvy_create_expense_once(uuid,uuid,jsonb,jsonb)','execute')")" = f

# Failure is atomic: the same new key can be retried with corrected data.
db <<SQL
set role authenticated; set test.uid='$one';
do \$\$
begin
  begin
    perform public.divvy_create_expense_once('$a','14700000-0000-0000-0000-000000000004',
      '{"cents":666,"category":"food","description":"Synthetic rollback","date":"2026-12-15"}','[{"userid":"$one","amount_cents":666}]');
    raise exception 'Expected injected write failure';
  exception when check_violation then null;
  end;
  if exists(select from divvy_expense_private.create_keys where request_id='14700000-0000-0000-0000-000000000004')
    then raise exception 'Failure persisted the request'; end if;
  begin
    perform public.divvy_create_expense_once('$a','$key','{}','[]');
    raise exception 'Changed payload unexpectedly created';
  exception when sqlstate 'P1471' then null;
  end;
end
\$\$;
reset role;
update public.expenses set description='Edited afterwards'
  where divvyid='$a' and paidbyuserid='$one';
SQL
test "$(as_user "$a" "$one" "$two" <<<"$retry_sql")" = "$first"

db <<SQL
delete from public.expensesplits using public.expenses e where expenseid=e.id and e.divvyid='$a' and e.paidbyuserid='$one';
delete from public.expenses where divvyid='$a' and paidbyuserid='$one';
set role authenticated; set test.uid='$one';
do \$\$
begin
  begin
    perform public.divvy_create_expense_once('$a','$key','$fields',
      '[{"userid":"$one","amount_cents":5000},{"userid":"$two","amount_cents":5001}]');
    raise exception 'Deleted expense resurrected';
  exception when sqlstate 'P1472' then null;
  end;
end
\$\$;
reset role;
set role authenticated; set test.uid='$two';
do \$\$
begin
  begin
    perform public.divvy_create_expense_once('$b','$key','$fields',
      '[{"userid":"$two","amount_cents":10001}]');
    raise exception 'Nonmember wrote to another group';
  exception when insufficient_privilege then null;
  end;
end
\$\$;
SQL
echo 'Expense create: concurrent exact receipt, scoped keys, rollback, edits and deleted-receipt tombstone verified'
