#!/usr/bin/env bash
set -euo pipefail
test "${PGHOST:-}" = 127.0.0.1
test "${PGPORT:-}" = 55483
test "${PGUSER:-}" = divvy_local
test "${PGDATABASE:-}" = divvy_test
sql=(psql -X -v ON_ERROR_STOP=1)
retire() { "${sql[@]}" -f supabase/maintenance/retire-legacy-settlements.sql; }
restore() { "${sql[@]}" -f supabase/maintenance/restore-legacy-settlements.sql; }
require_tables() {
  test "$("${sql[@]}" -Atc "select to_regclass('public.settlement_proposals') is not null and to_regclass('public.settlement_transactions') is not null")" = t
}
must_refuse() {
  local output
  if output=$(retire 2>&1) || ! grep -Fq "$1" <<<"$output"; then
    printf '%s\n' "$output" >&2
    exit 1
  fi
  require_tables
}
"${sql[@]}" -c 'create table public.user_profiles(id uuid primary key); create table public.payment_methods(id uuid primary key)'
retire
restore
require_tables
"${sql[@]}" -c "insert into public.settlement_proposals(title) values ('synthetic')"
must_refuse 'Legacy table contains data'
"${sql[@]}" -c 'delete from public.settlement_proposals; insert into public.settlement_transactions(amount) values (1)'
must_refuse 'Legacy table contains data'
"${sql[@]}" -c 'delete from public.settlement_transactions; create view public.legacy_proposal_consumer as select id from public.settlement_proposals'
must_refuse 'other objects depend on it'
"${sql[@]}" -c 'drop view public.legacy_proposal_consumer'
"${sql[@]}" -c "create function public.legacy_settlement_consumer() returns bigint language sql as 'select count(*) from public.settlement_transactions'"
must_refuse 'Legacy tables still have consumers'
"${sql[@]}" -c 'drop function public.legacy_settlement_consumer()'
retire
test "$("${sql[@]}" -Atc "select to_regclass('public.settlement_proposals') is null and to_regclass('public.settlement_transactions') is null and to_regclass('public.divvy_settlement_payments') is not null")" = t
retire
restore
require_tables
test "$("${sql[@]}" -Atc "select count(*) from pg_constraint where conrelid in ('public.settlement_proposals'::regclass,'public.settlement_transactions'::regclass) and contype='f'")" = 7
test "$("${sql[@]}" -Atc "select count(*) from pg_indexes where schemaname='public' and tablename in ('settlement_proposals','settlement_transactions')")" = 6
test "$("${sql[@]}" -Atc "select count(*) from pg_class where oid in ('public.settlement_proposals'::regclass,'public.settlement_transactions'::regclass) and relrowsecurity")" = 2
test "$("${sql[@]}" -Atc "select has_table_privilege('anon','public.settlement_transactions','MAINTAIN')")" = t
if restore >/dev/null 2>&1; then echo 'Restore overwrote existing tables' >&2; exit 1; fi
retire
