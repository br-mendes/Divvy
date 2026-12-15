#!/usr/bin/env bash
set -euo pipefail
test "${PGHOST:-}" = 127.0.0.1
test "${PGPORT:-}" = 55483
test "${PGUSER:-}" = divvy_local
test "${PGDATABASE:-}" = divvy_test
sql=(psql -X -v ON_ERROR_STOP=1)
run() { "${sql[@]}" -c "$1"; }
value() { "${sql[@]}" -Atc "$1"; }
retire() { "${sql[@]}" -f supabase/maintenance/retire-legacy-transactions.sql; }
restore() { "${sql[@]}" -f supabase/maintenance/restore-legacy-transactions.sql; }
must_refuse() {
  local output
  if output=$(retire 2>&1) || ! grep -Fq "$1" <<<"$output"; then printf '%s\n' "$output" >&2; exit 1; fi
  test "$(value "select to_regclass('public.transactions') is not null")" = t
}
run 'create table if not exists auth.users(id uuid primary key)'
run "create function public.get_my_divvies() returns setof uuid language sql as 'select null::uuid where false'"
baseline=$(value "select array[to_regclass('public.divvy_settlement_payments'),to_regclass('public.expenses'),to_regclass('public.divvy_expense_schedules')]::oid[]")
restore
run "alter table public.transactions disable trigger all; insert into public.transactions(divvyid,fromuserid,touserid,amount) values (gen_random_uuid(),gen_random_uuid(),gen_random_uuid(),1); alter table public.transactions enable trigger all"
must_refuse 'contains data'
run 'delete from public.transactions; create view public.legacy_transactions_reader as select id from public.transactions'
must_refuse 'other objects depend on it'
run 'drop view public.legacy_transactions_reader; alter table public.transactions add column drift text'
must_refuse 'schema changed'
run 'alter table public.transactions drop column drift'
retire
test "$(value "select to_regclass('public.transactions') is null")" = t
retire
restore
test "$(value "select count(*) from pg_policy where polrelid='public.transactions'::regclass")" = 2
test "$(value "select count(*) from pg_indexes where schemaname='public' and tablename='transactions'")" = 5
test "$(value "select count(*) from pg_constraint where conrelid='public.transactions'::regclass and contype='f'")" = 3
if restore >/dev/null 2>&1; then echo 'Restore overwrote existing table' >&2; exit 1; fi
retire
test "$(value "select array[to_regclass('public.divvy_settlement_payments'),to_regclass('public.expenses'),to_regclass('public.divvy_expense_schedules')]::oid[]")" = "$baseline"
