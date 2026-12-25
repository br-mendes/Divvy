#!/usr/bin/env bash
# Disposable local fixture; no caller connection, credentials, or data.
set -euo pipefail
umask 077
cd "$(dirname "$0")/../.."
unset PGHOSTADDR PGOPTIONS PGSERVICE PGSERVICEFILE PGPASSWORD PGSSLMODE
if ! command -v initdb >/dev/null; then export PATH="$(pg_config --bindir):$PATH"; fi
dir=$(mktemp -d)
trap 'pg_ctl -D "$dir/data" -m fast stop >/dev/null 2>&1 || true; rm -rf "$dir"' EXIT
export PGHOST=127.0.0.1 PGPORT=55539 PGUSER=divvy_local PGDATABASE=postgres PGPASSFILE="$dir/pgpass"
openssl rand -hex 32 >"$dir/password"
printf '127.0.0.1:%s:*:divvy_local:%s\n' "$PGPORT" "$(cat "$dir/password")" >"$PGPASSFILE"
initdb -D "$dir/data" -U "$PGUSER" --no-locale -E UTF8 -A scram-sha-256 --pwfile="$dir/password" >/dev/null
pg_ctl -D "$dir/data" -l "$dir/log" -o "-p $PGPORT -c listen_addresses=127.0.0.1 -c unix_socket_directories=''" start
createdb -w divvy_preflight
export PGDATABASE=divvy_preflight
psql -w -qX -v ON_ERROR_STOP=1 -f tests/db/reconciled-preflight-fixture.sql
check(){
  local phase="$1"
  psql -w -qX -v ON_ERROR_STOP=1 -v phase="$phase" -f supabase/maintenance/reconciled-live-preflight.sql
}
reject(){
  local phase="$1" label="$2"
  if check "$phase" >"$dir/reject.log" 2>&1; then
    echo "Incompatible schema accepted: $label" >&2; exit 1
  fi
  grep -F "$label" "$dir/reject.log"
  grep -F 'Preflight de metadados bloqueado' "$dir/reject.log"
}
change(){ psql -w -qX -v ON_ERROR_STOP=1 -c "$1"; }

check before
# Invalid baseline metadata: reject without altering application rows.
change 'alter table public.expenses alter column date type timestamp using date::timestamp'
reject before 'public.expenses.date requer date'
change 'alter table public.expenses alter column date type date using date::date'
change 'alter table public.expenses alter column date type timestamptz using date::timestamptz'
reject before 'public.expenses.date requer date'
change 'alter table public.expenses alter column date type date using date::date'
change 'alter table public.expense_categories drop column sortorder'
reject before 'public.expense_categories.sortorder requer integer'
change 'alter table public.expense_categories add column sortorder integer default 0'
change 'alter table public.expense_categories disable row level security'
reject before 'RLS/proprietário inseguro: public.expense_categories'
change 'alter table public.expense_categories enable row level security'
change "alter role authenticator set pgrst.db_schemas='public,divvy_revision_private'"
reject before 'schema protegido exposto'
change 'alter role authenticator reset pgrst.db_schemas'
reject before 'Exposição PostgREST não verificável'
change "alter role authenticator set pgrst.db_schemas='public,graphql_public'"
change 'create table public.requests(id uuid)'
reject before 'Relação legada precisa revisão: public.requests'
change 'drop table public.requests'
change 'create table public.fixture_fk(divvy_id uuid,user_id uuid,foreign key(divvy_id,user_id) references public.divvy_members(divvy_id,user_id))'
reject before 'FK para vínculo ativo exige revisão'
change 'drop table public.fixture_fk'
change 'grant insert(divvy_id) on public.divvy_members to authenticated'
reject before 'Escrita direta indevida: public.divvy_members / authenticated'
change 'revoke insert(divvy_id) on public.divvy_members from authenticated'
check before

for file in 20261225023000_member_departure_history.sql 20261225024000_balance_snapshot.sql \
  20261225024500_expense_csv_snapshot.sql 20261225025000_guard_archived_financial.sql \
  20261225025500_expense_revision.sql 20261225030000_membership_receipts.sql 20261225030500_invitation_receipts.sql; do
  psql -w -qX -v ON_ERROR_STOP=1 -f "supabase/migrations/$file"
done
check after
reject before 'Artefato de candidata já presente'

change 'alter table public.expenses disable trigger revision_expense'
reject after 'Gatilho ausente/desativado/divergente: public.expenses / revision_expense'
change 'alter table public.expenses enable trigger revision_expense'
change 'alter function public.divvy_balance_snapshot(uuid,date,date,boolean) security definer'
reject after 'Função/ACL/definição divergente: public.divvy_balance_snapshot'
change 'alter function public.divvy_balance_snapshot(uuid,date,date,boolean) security invoker'
change 'grant execute on function public.divvy_balance_snapshot(uuid,date,date,boolean) to anon'
reject after 'Função/ACL/definição divergente: public.divvy_balance_snapshot'
change 'revoke execute on function public.divvy_balance_snapshot(uuid,date,date,boolean) from anon'
change 'alter policy divvy_requests_receipt_scope on public.divvy_requests using(true)'
reject after 'Política RLS divergente: public.divvy_requests / divvy_requests_receipt_scope'
change "alter policy divvy_requests_receipt_scope on public.divvy_requests using(public.is_divvy_admin_or_creator(divvyid) or (public.divvy_in_group(divvyid) and requested_by=auth.uid() and type='remove_member' and status='pending' and receipt_verified))"
change 'drop index public.divvy_requests_pending_removal_once'
reject after 'Índice parcial do recibo pendente ausente'
change "create unique index divvy_requests_pending_removal_once on public.divvy_requests(divvyid,requested_by,target_userid) where type='remove_member' and status='pending' and receipt_verified"
change 'create policy fixture_extra_history on public.divvy_member_history for select to authenticated using(true)'
reject after 'Histórico: RLS/ACL de leitura ou política extra'
change 'drop policy fixture_extra_history on public.divvy_member_history'
change 'revoke select on public.divvy_member_history from authenticated'
reject after 'Histórico: RLS/ACL de leitura ou política extra'
change 'grant select on public.divvy_member_history to authenticated'
change 'alter table public.divvy_requests alter column receipt_verified set default true'
reject after 'public.divvy_requests.receipt_verified'
change 'alter table public.divvy_requests alter column receipt_verified set default false'
change 'grant truncate on public.divvy_requests to authenticated'
reject after 'TRUNCATE direto ignora RLS: public.divvy_requests'
change 'revoke truncate on public.divvy_requests from authenticated'
change "update storage.buckets set public=true where id='expense-attachments'"
reject after 'Bucket dedicado inexistente ou não privado'
change "update storage.buckets set public=false where id='expense-attachments'"
check after
echo 'READ ONLY preflight before/after and 20 incompatible-schema checks: PASS'
