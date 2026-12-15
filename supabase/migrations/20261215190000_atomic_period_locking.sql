-- Keep existing data/borrowing locks untouched. Only locks acquired by this
-- workflow are eligible to be removed by a later reopen.
begin;
set local lock_timeout = '5s';
create schema divvy_period_private;
revoke all on schema divvy_period_private from public, anon, authenticated, service_role;
create table divvy_period_private.owned_locks (
  expense_id uuid primary key references public.expenses(id) on delete cascade
);
-- The historical migration did not include this column; some databases already have it.
alter table public.divvy_periods add column if not exists reopened_at timestamptz;
alter table public.divvy_periods add column if not exists closed_by uuid;

create function public.divvy_change_period(p_group uuid,p_action text,p_from date default null,p_to date default null,p_period uuid default null)
returns jsonb language plpgsql security definer set search_path='' set lock_timeout='3s' as $$
declare
  actor uuid := auth.uid();
  selected public.divvy_periods%rowtype;
begin
  if actor is null or not (
    exists(select 1 from public.divvies g where g.id=p_group and g.creatorid=actor)
    or exists(select 1 from public.divvy_members m where m.divvy_id=p_group and m.user_id=actor and m.role in ('admin','owner'))
  ) then raise exception using errcode='42501',message='Group administrator required'; end if;

  if p_action='close' then
    if p_period is not null or p_from is null or p_to is null or not isfinite(p_from) or not isfinite(p_to)
       or p_from<date '0001-01-01' or p_to>date '9999-12-31' or p_from>p_to then
      raise exception using errcode='22023',message='Invalid period dates';
    end if;
  elsif p_action='reopen' then
    if p_period is null or p_from is not null or p_to is not null then
      raise exception using errcode='22023',message='Invalid period identifier';
    end if;
  else
    raise exception using errcode='22023',message='Invalid period action';
  end if;

  -- Same group key as the expenses trigger; other groups can write normally.
  perform pg_advisory_xact_lock(hashtextextended('divvy-period:'||p_group::text,0));

  if not exists(select 1 from public.divvies g where g.id=p_group and g.creatorid=actor)
     and not exists(select 1 from public.divvy_members m where m.divvy_id=p_group and m.user_id=actor and m.role in ('admin','owner')) then
    raise exception using errcode='42501',message='Group administrator required';
  end if;

  if p_action='close' then
    insert into public.divvy_periods as target (divvyid,period_from,period_to,status,closed_at,closed_by)
    values (p_group,p_from,p_to,'closed',statement_timestamp(),actor)
    on conflict(divvyid,period_from,period_to) do update
      set status='closed',closed_at=excluded.closed_at,closed_by=excluded.closed_by,reopened_at=null
      where target.status='open'
    returning * into selected;
    if not found then raise exception using errcode='P0001',message='Period already closed'; end if;

    with newly_locked as (
      update public.expenses e set locked=true
      where e.divvyid=p_group and e.date between p_from and p_to and e.locked is not true
      returning e.id
    )
    insert into divvy_period_private.owned_locks(expense_id)
    select id from newly_locked on conflict do nothing;
  else
    update public.divvy_periods p set status='open',reopened_at=statement_timestamp()
    where p.id=p_period and p.divvyid=p_group and p.status='closed' returning * into selected;
    if not found then raise exception using errcode='P0002',message='Closed period not found'; end if;

    with newly_unlocked as (
      update public.expenses e set locked=false
      where e.divvyid=p_group and e.date between selected.period_from and selected.period_to
        and exists(select 1 from divvy_period_private.owned_locks l where l.expense_id=e.id)
        and not exists(select 1 from public.divvy_periods p where p.divvyid=p_group
          and p.status='closed' and e.date between p.period_from and p.period_to)
      returning e.id
    )
    delete from divvy_period_private.owned_locks where expense_id in (select id from newly_unlocked);
  end if;

  return jsonb_build_object('id',selected.id,'divvyid',selected.divvyid,'period_from',selected.period_from,
    'period_to',selected.period_to,'status',selected.status,'closed_at',selected.closed_at,'reopened_at',selected.reopened_at);
end;
$$;
revoke all on function public.divvy_change_period(uuid,text,date,date,uuid) from public, anon, authenticated, service_role;
grant execute on function public.divvy_change_period(uuid,text,date,date,uuid) to authenticated;

-- Callers must use the transactional RPC instead of row writes that skip locks.
revoke insert, update, delete, truncate on public.divvy_periods from public, anon, authenticated;
-- Serialize expense writes with period changes. A writer can reach this trigger
-- with row locks already held, so do not wait on the advisory lock here. A
-- conflict rolls back the write rather than deadlocking with a period update.
create function divvy_period_private.guard_expense_date() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if tg_op <> 'INSERT' then
    if not pg_try_advisory_xact_lock_shared(hashtextextended('divvy-period:'||old.divvyid::text,0)) then
      raise exception using errcode='55P03',message='Concurrent changes to the period';
    end if;
    if tg_op='DELETE' then return old; end if;
  end if;
  if tg_op='INSERT' or new.divvyid is distinct from old.divvyid then
    if not pg_try_advisory_xact_lock_shared(hashtextextended('divvy-period:'||new.divvyid::text,0)) then
      raise exception using errcode='55P03',message='Concurrent changes to the period';
    end if;
  end if;
  if tg_op='INSERT' or new.divvyid is distinct from old.divvyid or new.date is distinct from old.date then
    if exists(select 1 from public.divvy_periods p where p.divvyid=new.divvyid
      and p.status='closed' and new.date between p.period_from and p.period_to)
    then raise exception using errcode='P0001',message='Closed period'; end if;
  end if;
  return new;
end;
$$;
revoke all on function divvy_period_private.guard_expense_date() from public, anon, authenticated, service_role;
create trigger divvy_guard_expense_period before insert or update or delete on public.expenses
for each row execute function divvy_period_private.guard_expense_date();
commit;
