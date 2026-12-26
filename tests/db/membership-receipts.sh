#!/usr/bin/env bash
# Isolated synthetic cluster; never use database credentials inherited from the caller.
set -euo pipefail
cd "$(dirname "$0")/../.."
umask 077
unset PGHOSTADDR PGOPTIONS PGSERVICE PGSERVICEFILE PGPASSWORD PGSSLMODE
if ! command -v initdb >/dev/null; then export PATH="$(pg_config --bindir):$PATH"; fi
dir=$(mktemp -d)
trap 'pg_ctl -D "$dir/data" -m fast stop >/dev/null 2>&1 || true; rm -rf "$dir"' EXIT
export PGHOST=127.0.0.1 PGPORT=55527 PGUSER=divvy_local PGDATABASE=postgres PGPASSFILE="$dir/pgpass"
openssl rand -hex 32 >"$dir/password"
printf '127.0.0.1:%s:*:divvy_local:%s\n' "$PGPORT" "$(cat "$dir/password")" >"$PGPASSFILE"
initdb -D "$dir/data" -U "$PGUSER" --no-locale -E UTF8 -A scram-sha-256 --pwfile="$dir/password" >/dev/null
pg_ctl -D "$dir/data" -l "$dir/log" -o "-p $PGPORT -c listen_addresses=127.0.0.1 -c unix_socket_directories=''" start
createdb divvy_test
export PGDATABASE=divvy_test
psql -qX -v ON_ERROR_STOP=1 -f tests/db/membership-receipts.sql
echo 'Verified receipt, exact tuple, legacy visibility, canonical helper and rejection tests passed'
# Two live transactions issuing the same verified request: exactly one can
# commit. Both hold the group share lock; the unique index orders the inserts.
psql -qX -v ON_ERROR_STOP=1 >"$dir/first.log" 2>&1 <<'SQL' &
begin;
set local role authenticated;
select set_config('test.uid','00000000-0000-0000-0000-000000000003',true);
insert into divvy_requests(divvyid,type,requested_by,target_userid)
values('00000000-0000-0000-0000-000000000010','remove_member',
 '00000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-000000000001');
\echo INSERTED
select pg_sleep(2);
commit;
SQL
child=$!
for _ in $(seq 1 100); do
  if grep -q '^INSERTED$' "$dir/first.log"; then break; fi
  if ! kill -0 "$child" 2>/dev/null; then cat "$dir/first.log"; exit 1; fi
  sleep .03
done
grep -q '^INSERTED$' "$dir/first.log"
psql -qX -v ON_ERROR_STOP=1 <<'SQL'
set role authenticated;
select set_config('test.uid','00000000-0000-0000-0000-000000000003',false);
do $$
begin
 begin
  insert into divvy_requests(divvyid,type,requested_by,target_userid)
  values('00000000-0000-0000-0000-000000000010','remove_member',
   '00000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-000000000001');
  raise exception 'Concurrent duplicate accepted';
 exception when unique_violation then null; end;
 if (select count(*) from divvy_requests where receipt_verified and status='pending')<>1
 then raise exception 'Concurrent receipt mismatch'; end if;
end $$;
SQL
wait "$child"
echo 'Two-session exact pending tuple uniqueness passed'
