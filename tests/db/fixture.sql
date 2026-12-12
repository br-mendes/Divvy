-- Only for a fresh, disposable local cluster created by the test harness.
create role anon;
create role authenticated;
\ir auth.sql
create table divvy_members(divvy_id uuid, user_id uuid, primary key(divvy_id,user_id));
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
insert into divvy_members values
 ('00000000-0000-0000-0000-000000000010','00000000-0000-0000-0000-000000000001'),
 ('00000000-0000-0000-0000-000000000010','00000000-0000-0000-0000-000000000002'),
 ('00000000-0000-0000-0000-000000000020','00000000-0000-0000-0000-000000000003');
insert into divvy_periods values ('00000000-0000-0000-0000-000000000010','2025-01-01','2025-01-31','closed');
