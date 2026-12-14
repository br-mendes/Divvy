#!/usr/bin/env bash
set -euo pipefail
test "${PGHOST:-}" = 127.0.0.1
test "${PGPORT:-}" = 55483
test "${PGUSER:-}" = divvy_local
test "${PGDATABASE:-}" = divvy_test
sql=(psql -X -v ON_ERROR_STOP=1)
run() { "${sql[@]}" -c "$1"; }
value() { "${sql[@]}" -Atc "$1"; }
retire() { "${sql[@]}" -f supabase/maintenance/retire-user-balances.sql; }
restore() { "${sql[@]}" -f supabase/maintenance/restore-user-balances.sql; }
must_refuse() {
  local output
  if output=$(retire 2>&1) || ! grep -Fq "$1" <<<"$output"; then
    printf '%s\n' "$output" >&2
    exit 1
  fi
  test "$(value "select to_regclass('public.user_balances') is not null")" = t
}
run 'create role postgres; grant create on schema public to postgres'
protected=$(value "select array[to_regclass('public.divvy_settlement_payments'), to_regclass('public.expenses'), to_regclass('public.divvy_expense_schedules'), to_regclass('public.divvies'), to_regclass('public.user_profiles')]::oid[]")
retire
restore
run 'insert into public.user_balances default values'
must_refuse 'contains data'
run 'delete from public.user_balances; create view public.legacy_balance_consumer as select id from public.user_balances'
must_refuse 'other objects depend on it'
run 'drop view public.legacy_balance_consumer'
run "create function public.legacy_balance_consumer() returns bigint language sql as 'select count(*) from public.user_balances'"
must_refuse 'still has consumers'
run 'drop function public.legacy_balance_consumer()'
run "create schema cron; create table cron.job(active boolean, command text); insert into cron.job values (true, 'select count(*) from public.user_balances')"
must_refuse 'referenced by an active job'
run 'drop table cron.job; drop schema cron'
run 'alter table public.user_balances add column changed integer'
must_refuse 'schema changed'
run 'alter table public.user_balances drop column changed'
run 'revoke select on public.user_balances from anon'
must_refuse 'schema changed'
run 'set role postgres; grant select on public.user_balances to anon; reset role'
retire
test "$(value "select to_regclass('public.user_balances') is null")" = t
retire
restore
test "$(value "select count(*) from pg_constraint where conrelid='public.user_balances'::regclass and contype='f'")" = 2
test "$(value "select count(*) from pg_indexes where schemaname='public' and tablename='user_balances'")" = 4
test "$(value "select relrowsecurity and not relforcerowsecurity from pg_class where oid='public.user_balances'::regclass")" = t
test "$(value "select has_table_privilege('anon','public.user_balances','MAINTAIN')")" = t
if restore >/dev/null 2>&1; then echo 'Restore overwrote existing table' >&2; exit 1; fi
retire
test "$(value "select array[to_regclass('public.divvy_settlement_payments'), to_regclass('public.expenses'), to_regclass('public.divvy_expense_schedules'), to_regclass('public.divvies'), to_regclass('public.user_profiles')]::oid[]")" = "$protected"
