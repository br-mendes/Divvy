alter table public.divvies add column isarchived boolean not null default false;
grant select on public.divvies to authenticated;
create schema storage;
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(id integer generated always as identity,bucket_id text not null,name text not null);
alter table storage.objects enable row level security;
grant usage on schema storage to authenticated,anon;
grant select,insert,update,delete on storage.objects to authenticated,anon;
create policy fixture_broad_storage on storage.objects using (true) with check(true);
insert into storage.buckets values ('receipts','receipts',false,1048576,null);
insert into storage.objects(bucket_id,name) values ('receipts','legacy');
insert into public.expenses(id,divvyid,paidbyuserid,amount,category,description,date)
values ('00000000-0000-0000-0000-000000000040','00000000-0000-0000-0000-000000000010','00000000-0000-0000-0000-000000000001',10,'test','fixture','2026-10-01');
insert into public.divvy_members values ('00000000-0000-0000-0000-000000000010','00000000-0000-0000-0000-000000000002','member');
create table public.expense_attachments(id uuid primary key default gen_random_uuid(),divvyid uuid not null,expenseid uuid not null,
 uploadedbyuserid uuid not null,bucket text not null default 'receipts',path text not null);
alter table public.expense_attachments enable row level security;
grant select,insert,update,delete on public.expense_attachments to authenticated;
create policy fixture_broad_metadata on public.expense_attachments for all to authenticated using(true) with check(true);
