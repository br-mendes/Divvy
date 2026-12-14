#!/usr/bin/env bash
set -euo pipefail
test "${PGHOST:-}" = 127.0.0.1
test "${PGPORT:-}" = 55483
test "${PGUSER:-}" = divvy_local
test "${PGDATABASE:-}" = divvy_test
sql=(psql -X -v ON_ERROR_STOP=1)
run() { "${sql[@]}" -c "$1"; }
value() { "${sql[@]}" -Atc "$1"; }
retire() { "${sql[@]}" -f supabase/maintenance/retire-legacy-recurrence.sql; }
restore() { "${sql[@]}" -f supabase/maintenance/restore-legacy-recurrence.sql; }
present() {
  value "select to_regclass('public.recurring_expenses') is not null and exists(select 1 from pg_attribute where attrelid='public.expenses'::regclass and attname='recurring_expense_id' and not attisdropped)"
}
must_refuse() {
  local output
  if output=$(retire 2>&1) || ! grep -Fq "$1" <<<"$output"; then printf '%s\n' "$output" >&2; exit 1; fi
  test "$(present)" = t
}
run 'create table if not exists public.expense_categories(id uuid primary key)'
baseline=$(value "select array[(select count(*) from public.expenses),(select count(*) from public.divvy_expense_schedules),to_regclass('public.divvy_expense_schedules')::oid::bigint,to_regclass('public.expenses')::oid::bigint]")
restore
run "insert into public.recurring_expenses (amount,description,frequency,start_date) values (2,'synthetic','monthly',date '2026-12-14')"
must_refuse 'Legacy recurrence data exists'
run 'delete from public.recurring_expenses; create view public.legacy_expense_col as select recurring_expense_id from public.expenses'
must_refuse 'Expense column has unexpected'
run 'drop view public.legacy_expense_col; create view public.legacy_recurrence_table as select id from public.recurring_expenses'
must_refuse 'other objects depend on it'
run 'drop view public.legacy_recurrence_table'
retire
test "$(present)" = f
test "$(value "select to_regclass('public.recurring_expenses') is null and not exists (select 1 from pg_attribute where attrelid='public.expenses'::regclass and attname='recurring_expense_id' and not attisdropped)")" = t
retire
restore
test "$(present)" = t
test "$(value "select count(*) from pg_constraint where conrelid='public.recurring_expenses'::regclass and contype='f'")" = 3
test "$(value "select relrowsecurity from pg_class where oid='public.recurring_expenses'::regclass")" = t
if restore >/dev/null 2>&1; then echo 'Restore overwrote existing table' >&2; exit 1; fi
retire
test "$(value "select array[(select count(*) from public.expenses),(select count(*) from public.divvy_expense_schedules),to_regclass('public.divvy_expense_schedules')::oid::bigint,to_regclass('public.expenses')::oid::bigint]")" = "$baseline"
