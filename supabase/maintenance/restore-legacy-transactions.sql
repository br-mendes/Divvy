-- Manual reversal of the empty legacy table. Restore only in the approved environment.
begin;
set local search_path = pg_catalog;
set local lock_timeout = '3s';
set local statement_timeout = '15s';
create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  divvyid uuid not null,
  fromuserid uuid not null,
  touserid uuid not null,
  amount numeric(10,2) not null,
  status text default 'pending',
  paidat timestamp without time zone,
  createdat timestamp without time zone default now(),
  updatedat timestamp without time zone default now(),
  constraint transactions_amount_check check (amount > 0),
  constraint transactions_status_check check (status in ('pending','paymentsent','confirmed','rejected')),
  constraint different_users check (fromuserid <> touserid),
  constraint transactions_divvyid_fkey foreign key (divvyid) references public.divvies (id) on delete cascade,
  constraint transactions_fromuserid_fkey foreign key (fromuserid) references auth.users (id),
  constraint transactions_touserid_fkey foreign key (touserid) references auth.users (id)
);
alter table public.transactions owner to postgres;
create index idx_transactions_divvyid on public.transactions (divvyid);
create index idx_transactions_status on public.transactions (status);
create index idx_transactions_fromuserid on public.transactions (fromuserid);
create index idx_transactions_touserid on public.transactions (touserid);
alter table public.transactions enable row level security;
create policy "View transactions" on public.transactions for select to public
  using (divvyid in (select public.get_my_divvies() as get_my_divvies));
create policy "Manage transactions" on public.transactions for all to public
  using ((fromuserid = auth.uid()) or (touserid = auth.uid()));
revoke all on public.transactions from public, anon, authenticated, service_role;
grant all privileges on public.transactions to postgres, anon, authenticated, service_role;
commit;
