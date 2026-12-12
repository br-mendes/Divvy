-- Only for a fresh, disposable local cluster created by the test harness.
create role anon;
create role authenticated;
\ir auth.sql
create table divvy_members(divvy_id uuid, user_id uuid, role text not null, primary key(divvy_id,user_id));
create table divvy_periods(divvyid uuid,period_from date,period_to date,status text);
create table expenses(
 id uuid primary key default gen_random_uuid(),divvyid uuid not null,paidbyuserid uuid not null,
 amount numeric(12,2) not null,category text not null,description text not null,date date not null,
 updatedat timestamp,locked boolean default false
);
create table expensesplits(
 expenseid uuid references expenses,participantuserid uuid,amountowed numeric(12,2) not null,
 primary key(expenseid,participantuserid),
 -- A fixture-only write failure after replacement starts.
 constraint injected_failure check (amountowed <> 6.66)
);
grant select on divvy_members,divvy_periods to authenticated;
grant select,insert,update,delete on expenses,expensesplits to authenticated;
alter table expenses enable row level security;
alter table expensesplits enable row level security;
create policy local_group on expenses to authenticated using (
 exists(select from divvy_members where divvy_id=divvyid and user_id=auth.uid())
);
create policy local_splits on expensesplits to authenticated using (
 exists(select from expenses where id=expenseid)
);
create table public.divvies(id uuid primary key,creatorid uuid not null);
create table public.userprofiles(id uuid primary key,email text not null);
create table public.divvymembers(divvyid uuid,userid uuid references userprofiles(id),email text not null, role text not null, unique(divvyid,userid));
create table public.divvyinvites(id uuid primary key,divvyid uuid,invitedemail text,invitedbyuserid uuid,
  acceptedby uuid,status text,createdat timestamp default now(),acceptedat timestamp,expiresat timestamp,unique(divvyid,invitedemail));
insert into auth.users select ('00000000-0000-0000-0000-00000000000'||i)::uuid,
  'test'||i||'@example.invalid',now() from generate_series(1,4) i;
insert into userprofiles select id,email from auth.users where email <> 'test4@example.invalid';
insert into divvies values
 ('00000000-0000-0000-0000-000000000010','00000000-0000-0000-0000-000000000001'),
 ('00000000-0000-0000-0000-000000000020','00000000-0000-0000-0000-000000000003');
alter table divvies add column name text default 'Example';
insert into divvy_members select id,creatorid,'owner' from divvies where id::text like '%10';
insert into divvymembers select d.id,d.creatorid,p.email,'admin' from divvies d join userprofiles p on d.creatorid=p.id where d.id::text like '%20';
grant select,insert,update,delete on divvy_members,divvymembers,divvyinvites to authenticated;
alter table divvy_members enable row level security;
create policy self_only on divvy_members for select to authenticated using(user_id=auth.uid());
create policy leave_self on divvy_members for delete to authenticated using(user_id=auth.uid());
insert into divvy_periods values ('00000000-0000-0000-0000-000000000010','2025-01-01','2025-01-31','closed');
