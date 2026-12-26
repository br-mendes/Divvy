-- Disposable prior schema shared by the departure/financial fixtures.
\ir member-departure-fixture.sql
alter table public.divvy_requests add column reason text, add column note text,
 add column decided_by uuid, add column decidedat timestamptz,
 add column createdat timestamptz not null default now(),
 add column updatedat timestamptz not null default now();
alter table public.divvy_requests enable row level security;
grant select,insert,update,delete on public.divvy_requests to authenticated;
create policy fixture_old_admin_select on public.divvy_requests for select to authenticated
 using(exists(select 1 from public.divvy_members m where m.divvy_id=divvyid
   and m.user_id=auth.uid() and m.role in ('owner','admin')));
create policy fixture_old_member_insert on public.divvy_requests for insert to authenticated with check(public.divvy_in_group(divvyid));
create policy fixture_old_admin_update on public.divvy_requests for update to authenticated
 using(exists(select 1 from public.divvy_members m where m.divvy_id=divvyid
   and m.user_id=auth.uid() and m.role in ('owner','admin')))
 with check(exists(select 1 from public.divvy_members m where m.divvy_id=divvyid
   and m.user_id=auth.uid() and m.role in ('owner','admin')));
create policy fixture_broad_old_delete on public.divvy_requests for delete to authenticated using(true);

alter table public.userprofiles add column fullname text,add column displayname text;
update public.userprofiles set displayname='Pessoa '||right(id::text,1);
grant select(id,fullname,displayname) on public.userprofiles to authenticated;
alter table public.userprofiles enable row level security;
create policy fixture_profile_read on public.userprofiles for select to authenticated using(id=auth.uid());

-- This models Storage authorization policies, not real object bytes or API.
create schema storage;
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(id integer generated always as identity,bucket_id text not null,name text not null);
alter table storage.objects enable row level security;
grant usage on schema storage to authenticated,anon;
grant select,insert,update,delete on storage.objects to authenticated,anon;
create policy fixture_broad_storage on storage.objects using(true) with check(true);
\ir ../../supabase/migrations/20261215190100_expense_create_idempotency.sql
\ir ../../supabase/migrations/20261215190200_scope_private_expense_attachment_storage.sql

-- Install the seven reconciled migrations in one database in actual filename order.
\ir ../../supabase/migrations/20261225023000_member_departure_history.sql
\ir ../../supabase/migrations/20261225024000_balance_snapshot.sql
\ir ../../supabase/migrations/20261225024500_expense_csv_snapshot.sql
\ir ../../supabase/migrations/20261225025000_guard_archived_financial.sql
\ir ../../supabase/migrations/20261225025500_expense_revision.sql
\ir ../../supabase/migrations/20261225030000_membership_receipts.sql
\ir ../../supabase/migrations/20261225030500_invitation_receipts.sql
