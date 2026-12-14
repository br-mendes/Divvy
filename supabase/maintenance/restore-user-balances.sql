-- Manual reversal of the empty legacy balance table. Does not overwrite a table.
begin;
set local search_path = pg_catalog;
set local lock_timeout = '3s';
set local statement_timeout = '15s';

create table public.user_balances (
  id uuid default gen_random_uuid() not null,
  user_id uuid,
  divvy_id uuid,
  balance_amount numeric(10,2) default 0,
  last_calculated_at timestamp with time zone default now(),
  created_at timestamp with time zone default now(),
  constraint user_balances_pkey primary key (id),
  constraint user_balances_user_id_divvy_id_key unique (user_id, divvy_id),
  constraint user_balances_user_id_fkey foreign key (user_id) references public.user_profiles (id) on delete cascade,
  constraint user_balances_divvy_id_fkey foreign key (divvy_id) references public.divvies (id) on delete cascade
);
alter table public.user_balances owner to postgres;
create index idx_user_balances_user_divvy on public.user_balances using btree (user_id, divvy_id);
create index idx_user_balances_amount on public.user_balances using btree (balance_amount);
alter table public.user_balances enable row level security;
revoke all on table public.user_balances from public, anon, authenticated, service_role;
grant all privileges on table public.user_balances to postgres, anon, authenticated, service_role;
commit;
