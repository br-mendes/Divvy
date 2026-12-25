#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
umask 077
unset PGHOSTADDR PGOPTIONS PGSERVICE PGSERVICEFILE PGPASSWORD PGSSLMODE
if ! command -v initdb >/dev/null; then export PATH="$(pg_config --bindir):$PATH"; fi
dir=$(mktemp -d)
trap 'pg_ctl -D "$dir/data" -m fast stop >/dev/null 2>&1 || true; rm -rf "$dir"' EXIT
export PGHOST=127.0.0.1 PGPORT=55531 PGUSER=divvy_local PGDATABASE=postgres PGPASSFILE="$dir/pgpass"
openssl rand -hex 32 >"$dir/password"
printf '127.0.0.1:%s:*:divvy_local:%s\n' "$PGPORT" "$(cat "$dir/password")" >"$PGPASSFILE"
initdb -D "$dir/data" -U "$PGUSER" --no-locale -E UTF8 -A scram-sha-256 --pwfile="$dir/password" >/dev/null
pg_ctl -D "$dir/data" -l "$dir/log" -o "-p $PGPORT -c listen_addresses=127.0.0.1 -c unix_socket_directories=''" start
createdb divvy_test
export PGDATABASE=divvy_test
psql -qX -v ON_ERROR_STOP=1 -f tests/db/member-departure-fixture.sql \
  -f supabase/migrations/20261225023000_member_departure_history.sql \
  -f supabase/migrations/20261225030500_invitation_receipts.sql \
  -f tests/db/invitation-receipts.sql
echo 'Exact preview, issuance and redeemed group, rollback, revocation after departure and archived rejoin: PASS'

# Use the independent open group for the conflicting lock. Owner C issues a
# token for A. The next two wrapper calls must fail without changing it.
g=00000000-0000-0000-0000-000000000020
owner=00000000-0000-0000-0000-000000000003
recipient=00000000-0000-0000-0000-000000000001
token=$(psql -qXAt -v ON_ERROR_STOP=1 <<SQL | tail -1
set role authenticated;
select set_config('test.uid','$owner',false);
select divvy_issue_invite_receipt('$g','test1@example.invalid')->>'token';
SQL
)
psql -qX -v ON_ERROR_STOP=1 >"$dir/writer.log" 2>&1 <<SQL &
begin;
select id from public.divvies where id='$g' for update;
\echo LOCKED
select pg_sleep(3);
commit;
SQL
writer=$!
for _ in $(seq 1 100); do
  grep -q '^LOCKED$' "$dir/writer.log" && break
  kill -0 "$writer" || { cat "$dir/writer.log"; exit 1; }
  sleep .03
done
grep -q '^LOCKED$' "$dir/writer.log"
psql -qX -v ON_ERROR_STOP=1 <<SQL
set role authenticated;
select set_config('test.uid','$owner',false);
do \$\$
begin
 begin perform public.divvy_issue_invite_receipt('$g','test1@example.invalid');
  raise exception 'Invite issuance ignored competing group lock'; exception when lock_not_available then null; end;
end \$\$;
select set_config('test.uid','$recipient',false);
do \$\$
begin
 begin perform public.divvy_redeem_invite_receipt('$token','$g');
  raise exception 'Invite redemption ignored competing group lock'; exception when lock_not_available then null; end;
 if public.divvy_invite_preview_receipt('$token') is null or public.divvy_in_group('$g') then
  raise exception 'Lock rejection partially modified invitation or roster';
 end if;
end \$\$;
SQL
wait "$writer"
psql -qX -v ON_ERROR_STOP=1 <<SQL
set role authenticated;
select set_config('test.uid','$recipient',false);
do \$\$
begin
 if public.divvy_redeem_invite_receipt('$token','$g')->>'divvyId'<>'$g' then
  raise exception 'Explicit retry after lock failed';
 end if;
end \$\$;
SQL
echo 'Real group lock rejects both wrapper calls and leaves the invitation valid until explicit retry: PASS'
