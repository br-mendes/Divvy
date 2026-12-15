-- Add a separate full-settlement guard after the existing expense/rateio guard.
-- No existing groups or payment records are rewritten.
begin;
set local lock_timeout = '5s';
do $$
begin
  if not exists(select 1 from pg_catalog.pg_trigger
    where tgrelid='public.divvies'::regclass and tgname='divvy_validate_group_closure' and tgenabled in ('O','A')) then
    raise exception 'Expense validation trigger must be active before settlement validation';
  end if;
end;
$$;

create function public.divvy_validate_settlement_before_closure() returns trigger
language plpgsql volatile security definer set search_path='' set row_security=off as $$
begin
  if current_setting('transaction_isolation') <> 'read committed' then
    raise exception using errcode='55000',message='Closure requires a current snapshot';
  end if;
  lock table public.divvy_members,public.expenses,public.expensesplits,public.divvy_settlement_payments in share mode nowait;

  if exists(select 1 from public.divvy_settlement_payments p where p.group_id=new.id and p.status='pending') then
    raise exception using errcode='PDS01',message='A payment awaits confirmation';
  end if;

  if exists(select 1 from public.divvy_settlement_payments p
    where p.group_id=new.id and p.status='confirmed' and (
      p.amount_cents<=0 or p.from_user_id=p.to_user_id or p.decided_by is distinct from p.to_user_id or p.decided_at is null
      or not exists(select 1 from public.divvy_members m where m.divvy_id=new.id and m.user_id=p.from_user_id)
      or not exists(select 1 from public.divvy_members m where m.divvy_id=new.id and m.user_id=p.to_user_id)
    )) then
    raise exception using errcode='PDS03',message='Confirmed payment cannot be reconciled with the group';
  end if;

  -- Group scope on every source. The first trigger has already proved that
  -- split cents match each expense and all participants are group members.
  if exists(
    with expenses as materialized (
      select e.id,e.paidbyuserid,e.amount from public.expenses e where e.divvyid=new.id
    ), payments as materialized (
      select p.from_user_id,p.to_user_id,p.amount_cents from public.divvy_settlement_payments p
      where p.group_id=new.id and p.status='confirmed'
    ), entries as (
      select e.paidbyuserid as member_id, e.amount::numeric*100 as cents from expenses e
      union all select s.participantuserid,-s.amountowed::numeric*100 from public.expensesplits s join expenses e on e.id=s.expenseid
      union all select p.from_user_id,p.amount_cents::numeric from payments p
      union all select p.to_user_id,-p.amount_cents::numeric from payments p
    )
    select 1 from entries group by member_id having sum(cents)<>0
  ) then
    raise exception using errcode='PDS02',message='Nonzero balances remain';
  end if;
  return new;
end;
$$;
revoke all on function public.divvy_validate_settlement_before_closure() from public,anon,authenticated,service_role;
create trigger divvy_validate_settlement_before_closure before update of isarchived on public.divvies
for each row when (new.isarchived is true and old.isarchived is distinct from true)
execute function public.divvy_validate_settlement_before_closure();

-- Serialize creation/decision against the parent row. A payment writer that
-- starts during the close must observe the final archived state before writing.
create function public.divvy_lock_open_group_for_settlement() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  perform 1 from public.divvies g where g.id=new.group_id and not coalesce(g.isarchived,false) for share;
  if not found then raise exception using errcode='42501',message='Group must be open to register or decide a payment'; end if;
  return new;
end;
$$;
revoke all on function public.divvy_lock_open_group_for_settlement() from public,anon,authenticated,service_role;
create trigger divvy_lock_open_group_for_settlement before insert or update on public.divvy_settlement_payments
for each row execute function public.divvy_lock_open_group_for_settlement();
commit;
