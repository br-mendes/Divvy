#!/usr/bin/env bash
# Run only within tests/db/run.sh's freshly created cluster.
set -euo pipefail
[[ ${PGHOST:-} == 127.0.0.1 && ${PGPORT:-} == 55483 && ${PGDATABASE:-} == divvy_test && ${PGUSER:-} == divvy_local ]]
log=$(mktemp)
child=''
cleanup() { if [[ -n $child ]]; then kill "$child" 2>/dev/null || true; wait "$child" 2>/dev/null || true; fi; rm -f "$log"; }
trap cleanup EXIT
psql -X -qAt -v ON_ERROR_STOP=1 >"$log" 2>&1 <<'SQL' &
BEGIN;
LOCK TABLE public.expenses IN ROW EXCLUSIVE MODE;
\echo DIVVY_PHASE_LOCKED
select pg_sleep(4);
ROLLBACK;
SQL
child=$!
for _ in $(seq 1 70); do
  if grep -q '^DIVVY_PHASE_LOCKED$' "$log"; then break; fi
  if ! kill -0 "$child" 2>/dev/null; then cat "$log"; exit 1; fi
  sleep .05
done
grep -q '^DIVVY_PHASE_LOCKED$' "$log"
psql -X -v ON_ERROR_STOP=1 <<'SQL'
begin;
do $$
declare g constant uuid:='00000000-0000-0000-0000-000000000010';
begin
  if (select isarchived from public.divvies where id=g) then raise exception 'Fixture must start open'; end if;
  begin
    update public.divvies set isarchived=true where id=g;
    raise exception 'Group closed while expense write lock was held';
  exception when lock_not_available then null;
  end;
  if (select isarchived from public.divvies where id=g) then raise exception 'Closure changed group after failed validation'; end if;
end $$;
rollback;
SQL
wait "$child"
child=''
echo 'Closure rejected a concurrent expense write without changing the group'
