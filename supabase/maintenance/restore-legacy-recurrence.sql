-- Manual restoration of the empty legacy schema, not an automatic migration.
begin;
set local search_path = pg_catalog;
set local lock_timeout = '3s';
set local statement_timeout = '15s';
create table public.recurring_expenses (
  id uuid primary key default gen_random_uuid(),
  divvy_id uuid,
  paid_by_user_id uuid,
  amount numeric(10,2) not null,
  currency varchar(3) default 'BRL',
  category_id uuid,
  description text not null,
  frequency varchar(20) not null,
  interval_value integer default 1,
  start_date date not null,
  end_date date,
  is_active boolean default true,
  last_generated_at timestamptz,
  next_due_at timestamptz,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  constraint recurring_expenses_divvy_id_fkey foreign key (divvy_id) references public.divvies (id) on delete cascade,
  constraint recurring_expenses_paid_by_user_id_fkey foreign key (paid_by_user_id) references public.user_profiles (id),
  constraint recurring_expenses_category_id_fkey foreign key (category_id) references public.expense_categories (id),
  constraint recurring_expenses_frequency_check check (frequency in ('daily','weekly','monthly','yearly'))
);
alter table public.recurring_expenses owner to postgres;
create index idx_recurring_expenses_divvy_id on public.recurring_expenses (divvy_id);
create index idx_recurring_expenses_paid_by on public.recurring_expenses (paid_by_user_id);
create index idx_recurring_expenses_next_due on public.recurring_expenses (next_due_at) where is_active = true;
alter table public.recurring_expenses enable row level security;
revoke all on public.recurring_expenses from public, anon, authenticated, service_role;
grant all privileges on public.recurring_expenses to postgres, anon, authenticated, service_role;
alter table public.expenses add column recurring_expense_id uuid;
alter table public.expenses add constraint expenses_recurring_expense_id_fkey
  foreign key (recurring_expense_id) references public.recurring_expenses (id);
commit;
