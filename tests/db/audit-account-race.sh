#!/usr/bin/env bash
# Use the existing disposable suite cluster. No fixed waits on external state.
set -euo pipefail
test "${PGHOST:-}" = 127.0.0.1
test "${PGPORT:-}" = 55483
test "${PGUSER:-}" = divvy_local
test "${PGDATABASE:-}" = divvy_test
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
sql=(psql -X -v ON_ERROR_STOP=1)
{ sed '/^set local role audit_fixture_anon;/,$d' tests/db/audit-owner-scope.sql; echo 'commit;'; } | "${sql[@]}" >/dev/null
wait_active() {
  local tag=$1 kind=$2
  for _ in {1..100}; do
    if [[ $("${sql[@]}" -Atc "select exists(select 1 from pg_stat_activity where application_name='$tag' and wait_event_type='$kind')") == t ]]; then return; fi
    sleep .03
  done
  echo "Expected fixture wait not observed: $tag / $kind" >&2
  exit 1
}
run_case() {
  local name=$1 holder=$2 follower=$3
  { echo 'begin; set local statement_timeout=8000; set local lock_timeout=5000;'; echo "$holder"; echo 'select pg_sleep(2.5); commit;'; } | PGAPPNAME=fixture_holder "${sql[@]}" -At >"$tmp/first" &
  local first=$!
  wait_active fixture_holder Timeout
  { echo 'begin; set local statement_timeout=8000; set local lock_timeout=5000;'; echo "$follower"; echo 'commit;'; } | PGAPPNAME=fixture_follower "${sql[@]}" -At >"$tmp/second" &
  local second=$!
  wait_active fixture_follower Lock
  wait "$first"; wait "$second"
  if [[ $name == method_first ]]; then grep -qx t "$tmp/first"; else grep -qx f "$tmp/second"; fi
  [[ $("${sql[@]}" -Atc "select not exists(select 1 from audit_fixture.users where id=1) and not exists(select 1 from audit_fixture.methods where user_id=1) and not exists(select 1 from audit_fixture.events) and exists(select 1 from audit_fixture.methods where user_id=2)") == t ]]
  printf '%s: lock observed and cascade verified\n' "$name"
}
owner="set local role audit_fixture_auth; select set_config('audit_fixture.subject','1',true); select audit_fixture.remove_method(11);"
account="delete from audit_fixture.users where id=1;"
run_case method_first "$owner" "$account"
"${sql[@]}" -q -c "insert into audit_fixture.users values(1); insert into audit_fixture.profiles values(1); insert into audit_fixture.methods values(11,1,'fixture');"
run_case account_first "$account" "$owner"
