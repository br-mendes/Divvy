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
