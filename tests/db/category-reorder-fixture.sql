\set ON_ERROR_STOP on
create table if not exists public.expense_categories(id uuid primary key);
alter table public.expense_categories add column if not exists divvyid uuid not null;
alter table public.expense_categories add column if not exists isarchived boolean not null default false;
alter table public.expense_categories add column if not exists sortorder integer default 0;
alter table public.expense_categories add column if not exists updatedat timestamp without time zone;
alter table public.expense_categories enable row level security;
grant select,update on public.expense_categories to authenticated;
create policy fixture_category_select on public.expense_categories for select to authenticated
  using (divvyid::text=current_setting('divvy.fixture_category_group',true));
create policy fixture_category_update on public.expense_categories for update to authenticated
  using (divvyid::text=current_setting('divvy.fixture_category_group',true))
  with check (
    divvyid::text=current_setting('divvy.fixture_category_group',true)
    and (current_setting('divvy.fixture_block_10',true) is distinct from 'yes' or sortorder<>10)
  );
insert into public.expense_categories(id,divvyid,sortorder,isarchived) values
 ('00000000-0000-0000-0000-000000000015','00000000-0000-0000-0000-000000000001',null,false),
 ('00000000-0000-0000-0000-000000000016','00000000-0000-0000-0000-000000000001',0,false),
 ('00000000-0000-0000-0000-000000000011','00000000-0000-0000-0000-000000000001',10,false),
 ('00000000-0000-0000-0000-000000000012','00000000-0000-0000-0000-000000000001',20,false),
 ('00000000-0000-0000-0000-000000000013','00000000-0000-0000-0000-000000000001',30,false),
 ('00000000-0000-0000-0000-000000000014','00000000-0000-0000-0000-000000000001',15,true),
 ('00000000-0000-0000-0000-000000000021','00000000-0000-0000-0000-000000000002',10,false);
