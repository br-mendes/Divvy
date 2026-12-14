#!/usr/bin/env bash
# Invoked only by tests/db/run.sh on the disposable cluster.
set -euo pipefail
test "${PGHOST:-}" = 127.0.0.1
test "${PGPORT:-}" = 55483
test "${PGUSER:-}" = divvy_local
test "${PGDATABASE:-}" = divvy_test
sql=(psql -X -v ON_ERROR_STOP=1)
retire() { "${sql[@]}" -f supabase/maintenance/retire-broadcastmessages.sql; }
must_refuse() {
  local output
  if output=$(retire 2>&1); then
    echo 'Obsolete table was removed despite a guard' >&2
    exit 1
  fi
  grep -Fq "$1" <<<"$output" || { printf '%s\n' "$output" >&2; exit 1; }
}
"${sql[@]}" -c 'create table public.broadcastmessages (id integer primary key)'
"${sql[@]}" -c 'insert into public.broadcastmessages values (1)'
must_refuse 'Obsolete table still contains data'
test "$("${sql[@]}" -Atc 'select count(*) from public.broadcastmessages')" = 1
"${sql[@]}" -c 'delete from public.broadcastmessages'
"${sql[@]}" -c 'create view public.broadcast_read_test as select id from public.broadcastmessages'
must_refuse 'other objects depend on it'
"${sql[@]}" -c 'drop view public.broadcast_read_test'
"${sql[@]}" -c "create function public.broadcast_consumer_test() returns integer language sql as 'select count(*)::int from public.broadcastmessages'"
must_refuse 'Obsolete table still has database consumers'
"${sql[@]}" -c 'drop function public.broadcast_consumer_test()'
"${sql[@]}" -c 'alter table public.broadcastmessages enable row level security'
"${sql[@]}" -c 'create policy isolated_test on public.broadcastmessages for select using (false)'
retire
test "$("${sql[@]}" -Atc "select to_regclass('public.broadcastmessages') is null")" = t
retire

# Restore the inspected shape and policies using a fictitious administrator.
"${sql[@]}" -c 'alter table public.userprofiles add column is_super_admin boolean default false'
"${sql[@]}" -c "create function auth.jwt() returns jsonb language sql as \$\$ select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb, '{}'::jsonb) \$\$"
restore() {
  "${sql[@]}" -v broadcast_admin_email=admin@example.test -f supabase/maintenance/restore-broadcastmessages.sql
}
restore
test "$("${sql[@]}" -Atc 'select count(*) from public.broadcastmessages')" = 0
test "$("${sql[@]}" -Atc "select relrowsecurity from pg_class where oid='public.broadcastmessages'::regclass")" = t
test "$("${sql[@]}" -Atc "select count(*) from pg_policies where schemaname='public' and tablename='broadcastmessages'")" = 6
test "$("${sql[@]}" -Atc "select count(*) from pg_constraint where conrelid='public.broadcastmessages'::regclass and contype in ('p','c')")" = 2
test "$("${sql[@]}" -Atc "select has_table_privilege('anon','public.broadcastmessages','MAINTAIN')")" = t
test "$("${sql[@]}" -Atc "select count(*) from public.broadcastmessages")" = 0
if restore >/dev/null 2>&1; then
  echo 'Restore must not overwrite an existing table' >&2
  exit 1
fi
retire
test "$("${sql[@]}" -Atc "select to_regclass('public.broadcastmessages') is null")" = t
