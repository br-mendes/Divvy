-- Additive. This ledger records only reports about transfers made outside Divvy.
begin;
set local lock_timeout='5s';
create table public.divvy_settlement_payments (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.divvies(id) on delete cascade,
  from_user_id uuid not null default auth.uid(),
  to_user_id uuid not null,
  request_id uuid not null,
  amount_cents bigint not null check (amount_cents between 1 and 999999999999),
  paid_on date not null check (paid_on between date '2000-01-01' and date '9999-12-31'),
  status text not null default 'pending' check (status in ('pending','confirmed','rejected','withdrawn')),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by uuid,
  unique(group_id,from_user_id,request_id),
  check (from_user_id<>to_user_id),
  check ((status='pending' and decided_at is null and decided_by is null) or
         (status<>'pending' and decided_at is not null and decided_by is not null))
);
create index divvy_settlement_history_idx on public.divvy_settlement_payments(group_id,created_at desc,id);
create index divvy_settlement_status_idx on public.divvy_settlement_payments(group_id,status);
alter table public.divvy_settlement_payments enable row level security;
revoke all on public.divvy_settlement_payments from public, anon, authenticated;
grant select on public.divvy_settlement_payments to authenticated;
grant insert (group_id,to_user_id,request_id,amount_cents,paid_on) on public.divvy_settlement_payments to authenticated;
grant update (status) on public.divvy_settlement_payments to authenticated;

create policy settlement_group_reads on public.divvy_settlement_payments for select to authenticated
using (public.divvy_in_group(group_id));
create policy settlement_payer_reports on public.divvy_settlement_payments for insert to authenticated
with check (
  from_user_id=(select auth.uid()) and public.divvy_in_group(group_id) and status='pending'
  and paid_on <= (statement_timestamp() at time zone 'America/Sao_Paulo')::date
  and exists (select from public.divvies d where d.id=group_id and not coalesce(d.isarchived,false))
  and exists (select from public.divvy_members m where m.divvy_id=group_id and m.user_id=to_user_id)
);
create policy settlement_parties_decide on public.divvy_settlement_payments for update to authenticated
using (
  status='pending' and (select auth.uid()) in (from_user_id,to_user_id) and public.divvy_in_group(group_id)
  and exists (select from public.divvies d where d.id=group_id and not coalesce(d.isarchived,false))
)
with check (
  (select auth.uid()) in (from_user_id,to_user_id) and public.divvy_in_group(group_id)
  and exists (select from public.divvies d where d.id=group_id and not coalesce(d.isarchived,false))
);

create function public.divvy_settlement_decision() returns trigger
language plpgsql security invoker set search_path='' as $$
declare actor uuid := auth.uid();
begin
  if actor is null or old.status<>'pending' or not (
    (actor=old.to_user_id and new.status in ('confirmed','rejected')) or
    (actor=old.from_user_id and new.status='withdrawn')
  ) then
    raise exception 'Invalid settlement transition' using errcode='42501';
  end if;
  if new.status='confirmed' and (
    select count(*) from public.divvy_members m
      where m.divvy_id=old.group_id and m.user_id in (old.from_user_id,old.to_user_id)
  )<>2 then
    raise exception 'Both participants must still belong to the group' using errcode='42501';
  end if;
  new.decided_at := statement_timestamp();
  new.decided_by := actor;
  return new;
end;
$$;
revoke all on function public.divvy_settlement_decision() from public, anon, authenticated;
create trigger divvy_settlement_decision before update of status on public.divvy_settlement_payments
for each row execute function public.divvy_settlement_decision();
commit;
