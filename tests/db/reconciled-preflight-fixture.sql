-- Extended synthetic baseline for the READ ONLY metadata preflight.
-- Application fixture data is fake; production data/schema is not consulted.
\ir member-departure-fixture.sql
create role authenticator nologin noinherit;
grant anon,authenticated to authenticator;
alter role authenticator set pgrst.db_schemas='public,graphql_public';

alter table public.divvies add column description text,add column createdat timestamptz not null default now();
alter table public.divvy_members add column id uuid not null default gen_random_uuid() unique,
 add column created_at timestamptz not null default now();
alter table public.expenses add column createdat timestamptz not null default now();
alter table public.divvy_periods add column createdat timestamptz not null default now();
alter table public.divvy_requests add column reason text,add column note text,add column decided_by uuid,
 add column decidedat timestamptz,add column createdat timestamptz not null default now(),
 add column updatedat timestamptz not null default now();
alter table public.expense_categories add column name text not null,add column slug text not null,
 add column icon text,add column color text,add column sortorder integer default 0,
 add column isarchived boolean not null default false,add column createdat timestamptz not null default now(),
 add column updatedat timestamp;
alter table public.expense_attachments add column filename text not null,add column mimetype text,
 add column sizebytes bigint,add column createdat timestamptz not null default now();
alter table public.userprofiles add column fullname text,add column displayname text;
grant select(id,email,fullname,displayname) on public.userprofiles to authenticated;
alter table public.userprofiles enable row level security;
create policy fixture_profile_read on public.userprofiles for select to authenticated using(id=auth.uid());

alter table public.divvy_requests enable row level security;
grant select,insert,update,delete on public.divvy_requests to authenticated;
create policy fixture_old_admin_select on public.divvy_requests for select to authenticated
 using(exists(select 1 from public.divvy_members m where m.divvy_id=divvyid
   and m.user_id=auth.uid() and m.role in ('owner','admin')));
create policy fixture_old_member_insert on public.divvy_requests for insert to authenticated with check(public.divvy_in_group(divvyid));
create policy fixture_old_admin_update on public.divvy_requests for update to authenticated
 using(exists(select 1 from public.divvy_members m where m.divvy_id=divvyid and m.user_id=auth.uid()
   and m.role in ('owner','admin')))
 with check(exists(select 1 from public.divvy_members m where m.divvy_id=divvyid and m.user_id=auth.uid()
   and m.role in ('owner','admin')));

alter table public.divvymembers enable row level security;
create policy fixture_mirror_read on public.divvymembers for select to authenticated using(public.divvy_in_group(divvyid));
alter table public.divvy_periods enable row level security;
create policy fixture_period_read on public.divvy_periods for select to authenticated using(public.divvy_in_group(divvyid));
alter table public.divvyinvites enable row level security;
alter table public.payments enable row level security;
alter table public.transactions enable row level security;
grant select on public.payments,public.transactions to authenticated;
create policy fixture_payment_read on public.payments for select to authenticated using(public.divvy_in_group(divvyid));
create policy fixture_transaction_read on public.transactions for select to authenticated using(public.divvy_in_group(divvyid));

create schema storage;
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(id integer generated always as identity,bucket_id text not null,name text not null);
alter table storage.objects enable row level security;
grant usage on schema storage to authenticated,anon;
grant select,insert,update,delete on storage.objects to authenticated,anon;
create policy fixture_broad_storage on storage.objects using(true) with check(true);
\ir ../../supabase/migrations/20261215190100_expense_create_idempotency.sql
\ir ../../supabase/migrations/20261215190200_scope_private_expense_attachment_storage.sql
\ir ../../supabase/maintenance/enable-category-reorder.sql
