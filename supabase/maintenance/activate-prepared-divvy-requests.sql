-- Only for the table created by prepare-missing-divvy-requests.sql.
-- Apply after the seven candidate migrations and their after-preflight PASS,
-- while application and Data API mutations are still contained.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';
set local search_path = pg_catalog, public;
do $$
declare
  rel regclass := to_regclass('public.divvy_requests');
begin
  if rel is null or not exists(select 1 from pg_class c
    where c.oid=rel and c.relrowsecurity)
    or not exists(select 1 from pg_attribute a where a.attrelid=rel
      and a.attname='receipt_verified' and a.atttypid='boolean'::regtype
      and a.attnotnull and not a.attisdropped)
    or not exists(select 1 from pg_trigger t where t.tgrelid=rel
      and t.tgname='departure_guard_request' and t.tgenabled in ('O','A'))
    or not exists(select 1 from pg_trigger t where t.tgrelid=rel
      and t.tgname='removal_receipt_provenance' and t.tgenabled in ('O','A'))
    or (select count(*) from pg_policy where polrelid=rel)<>6
    or (select count(*) from pg_policy where polrelid=rel and polpermissive)<>1
    or not exists(select 1 from pg_policy where polrelid=rel and polpermissive
      and polname='divvy_requests_own_pending_receipt')
    or (select count(*) from pg_policy where polrelid=rel and not polpermissive
      and polname in ('departure_active_read','departure_anon_denied',
        'divvy_requests_receipt_scope','divvy_requests_receipt_insert_scope',
        'divvy_requests_no_direct_delete'))<>5
    or has_table_privilege('authenticated',rel,'DELETE')
    or has_table_privilege('authenticated',rel,'TRUNCATE')
    or has_table_privilege('anon',rel,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE')
    or has_table_privilege('service_role',rel,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE')
  then
    raise exception 'Solicitações não estão no estado preparado e verificado; não ativar';
  end if;
end
$$;
create policy request_bootstrap_admin_select on public.divvy_requests
  for select to authenticated using (
    public.divvy_in_group(divvyid) and public.is_divvy_admin_or_creator(divvyid,auth.uid())
  );
create policy request_bootstrap_member_insert on public.divvy_requests
  for insert to authenticated with check (
    public.divvy_in_group(divvyid) and requested_by=auth.uid()
    and target_userid<>auth.uid() and type='remove_member' and status='pending'
    and receipt_verified and decided_by is null and decidedat is null and note is null
  );
create policy request_bootstrap_admin_reject on public.divvy_requests
  for update to authenticated using (
    public.divvy_in_group(divvyid) and public.is_divvy_admin_or_creator(divvyid,auth.uid())
    and type='remove_member' and status='pending'
  ) with check (
    public.divvy_in_group(divvyid) and public.is_divvy_admin_or_creator(divvyid,auth.uid())
    and type='remove_member' and status='rejected' and decided_by=auth.uid() and decidedat is not null
  );
commit;
