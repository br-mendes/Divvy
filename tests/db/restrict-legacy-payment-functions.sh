#!/usr/bin/env bash
set -euo pipefail
test "${PGHOST:-}" = 127.0.0.1
test "${PGPORT:-}" = 55483
test "${PGUSER:-}" = divvy_local
test "${PGDATABASE:-}" = divvy_test
sql=(psql -X -v ON_ERROR_STOP=1)
script=supabase/maintenance/restrict-legacy-payment-functions.sql
"${sql[@]}" <<'SQL'
create function public.delete_payment_method(uuid) returns boolean language sql security definer as 'select true';
create function public.toggle_payment_method_visibility(uuid,boolean) returns boolean language sql security definer as 'select true';
grant execute on function public.delete_payment_method(uuid), public.toggle_payment_method_visibility(uuid,boolean) to anon, authenticated, service_role;
SQL
for i in 1 2; do "${sql[@]}" -f "$script"; done
test "$("${sql[@]}" -Atc "select count(*) from pg_proc where oid in ('public.delete_payment_method(uuid)'::regprocedure, 'public.toggle_payment_method_visibility(uuid,boolean)'::regprocedure) and not has_function_privilege('anon',oid,'EXECUTE') and has_function_privilege('authenticated',oid,'EXECUTE') and has_function_privilege('service_role',oid,'EXECUTE')")" = 2
"${sql[@]}" -c "grant execute on function public.delete_payment_method(uuid) to anon; revoke execute on function public.toggle_payment_method_visibility(uuid,boolean) from authenticated"
if "${sql[@]}" -f "$script" >/dev/null 2>&1; then
  echo 'The operation accepted unexpected permission drift' >&2
  exit 1
fi
test "$("${sql[@]}" -Atc "select has_function_privilege('anon','public.delete_payment_method(uuid)','EXECUTE')")" = t
