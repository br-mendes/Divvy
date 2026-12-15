#!/usr/bin/env bash
# Fresh private database only; never uses inherited database addresses or secrets.
set -euo pipefail
umask 077
cd "$(dirname "$0")/../.."
unset PGHOSTADDR PGOPTIONS PGSERVICE PGSERVICEFILE PGPASSWORD PGSSLMODE
if ! command -v initdb >/dev/null; then export PATH="$(pg_config --bindir):$PATH"; fi
dir=$(mktemp -d)
child=''
trap 'if [[ -n $child ]]; then kill "$child" 2>/dev/null || true; fi; pg_ctl -D "$dir/data" -m fast stop >/dev/null 2>&1 || true; rm -rf "$dir"' EXIT
export PGHOST=127.0.0.1 PGPORT=55491 PGUSER=divvy_local PGDATABASE=postgres PGPASSFILE="$dir/pgpass"
openssl rand -hex 32 >"$dir/password"
printf '127.0.0.1:%s:*:%s:%s\n' "$PGPORT" "$PGUSER" "$(cat "$dir/password")" >"$PGPASSFILE"
initdb -D "$dir/data" -U "$PGUSER" --no-locale -E UTF8 -A scram-sha-256 --pwfile="$dir/password" ${DIVVY_PG_SHARE_DIR:+-L "$DIVVY_PG_SHARE_DIR"} >/dev/null
pg_ctl -D "$dir/data" -l "$dir/log" -o "-p $PGPORT -c listen_addresses=127.0.0.1 -c unix_socket_directories=''" start || { cat "$dir/log"; exit 1; }
psql -Xq -v ON_ERROR_STOP=1 -f tests/db/fixture.sql -c 'create role service_role' -f tests/db/atomic-period-locking.sql
# Hold a real expense writer in one process while another calls the RPC.
psql -XqAt -v ON_ERROR_STOP=1 >"$dir/concurrency" 2>&1 <<'SQL' &
begin;
update public.expenses set description='still writing' where id='10000000-0000-0000-0000-000000000001';
\echo LOCKED
select pg_sleep(4.5);
rollback;
SQL
child=$!
for _ in $(seq 1 80); do
  if grep -q '^LOCKED$' "$dir/concurrency"; then break; fi
  if ! kill -0 "$child" 2>/dev/null; then cat "$dir/concurrency"; exit 1; fi
  sleep .05
done
grep -q '^LOCKED$' "$dir/concurrency"
psql -Xq -v ON_ERROR_STOP=1 <<'SQL'
-- A second writer in the same group can edit a distinct row; only a period
-- operation must wait for exclusive ownership of this group's lock.
update public.expenses set description='ordinary parallel edit' where id='10000000-0000-0000-0000-000000000002';
set role authenticated;
select set_config('test.uid','00000000-0000-0000-0000-000000000003',false);
select public.divvy_change_period('00000000-0000-0000-0000-000000000020','close','2026-12-01','2026-12-02');
select set_config('test.uid','00000000-0000-0000-0000-000000000001',false);
do $$
begin
  begin
    perform public.divvy_change_period('00000000-0000-0000-0000-000000000010','close','2026-12-02','2026-12-08');
    raise exception 'Expected a bounded timeout for competing group write';
  exception when lock_not_available then null;
  end;
  if exists (select 1 from public.divvy_periods where period_from='2026-12-02') then
    raise exception 'Unsuccessful close created a period';
  end if;
end $$;
SQL
wait "$child"
child=''
echo 'Atomic period permissions, isolation, rollback, overlapping locks and concurrency passed'
