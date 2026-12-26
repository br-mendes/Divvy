\ir fixture.sql
create role service_role;
\ir ../../supabase/migrations/20261212160000_atomic_expenses.sql
\ir ../../supabase/migrations/20261212163000_membership_bridge.sql
alter table public.divvies add column isarchived boolean default false, add column type text default 'trip', add column endedat timestamp, add column is_fixed boolean default true;
alter table public.expenses add column currency text default 'BRL';
grant select,update on public.divvies to authenticated;
alter table public.divvies enable row level security;
create policy fixture_read_groups on public.divvies for select to authenticated using(public.divvy_in_group(id));
create policy fixture_close_owner on public.divvies for update to authenticated using(creatorid=auth.uid()) with check(creatorid=auth.uid());
\ir ../../supabase/migrations/20261214150256_divvy_recurrence.sql
\ir ../../supabase/migrations/20261214155638_divvy_settlement_payments.sql
\ir ../../supabase/migrations/20261215113001_validate_group_closure.sql
\ir ../../supabase/migrations/20261215163000_recurrence_eligibility.sql
\ir ../../supabase/migrations/20261215163100_monthly_group_obligations.sql
\ir ../../supabase/migrations/20261215164200_require_confirmed_group_settlement.sql
-- Documented baseline extras (fixture omits these tables).
create table public.divvy_requests(id uuid primary key default gen_random_uuid(),divvyid uuid not null,type text not null,
 status text not null default 'pending',requested_by uuid not null,target_userid uuid not null);
create table public.payments(id uuid primary key default gen_random_uuid(),divvyid uuid not null,from_userid uuid not null,to_userid uuid not null);
create table public.transactions(id uuid primary key default gen_random_uuid(),divvyid uuid not null,fromuserid uuid not null,touserid uuid not null);
create table public.expense_attachments(id uuid primary key default gen_random_uuid(),divvyid uuid not null,expenseid uuid not null,
 divvy_id uuid,expense_id uuid,uploadedbyuserid uuid not null,bucket text not null default 'expense-attachments',path text not null);
alter table public.expense_attachments enable row level security;
grant select,insert,update,delete on public.expense_attachments to authenticated;
create table public.expense_categories(id uuid primary key default gen_random_uuid(),divvyid uuid not null,divvy_id uuid);
alter table public.expense_categories enable row level security;
grant select,insert,update,delete,truncate on public.expense_categories to authenticated;
create policy fixture_broad_category on public.expense_categories for all to authenticated using(true) with check(true);
create policy fixture_broad_metadata on public.expense_attachments for all to authenticated using(true) with check(true);
alter table public.divvy_periods add column id uuid not null default gen_random_uuid() primary key;
alter table public.divvy_periods add column closed_at timestamptz;
alter table public.divvy_periods add unique(divvyid,period_from,period_to);
\ir ../../supabase/migrations/20261215190000_atomic_period_locking.sql
