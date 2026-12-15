-- Additive: existing groups and schedules retain their values and ownership.
begin;
set local lock_timeout = '5s';
alter table public.divvies add column if not exists is_fixed boolean not null default false;

create function divvy_recurrence_private.group_is_fixed(p_type text, p_fixed boolean)
returns boolean language sql immutable set search_path='' as $$
  select coalesce(p_fixed,false) or coalesce(p_type in ('home','roommate','couple'),false)
$$;
revoke all on function divvy_recurrence_private.group_is_fixed(text,boolean) from public, anon, authenticated;

create function divvy_recurrence_private.require_eligible_group() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if tg_op = 'UPDATE' then
    if new.next_on = old.next_on and (old.active or not new.active) then return new; end if;
  end if;
  -- Coordinate with group archiving/unfixing for this transaction.
  perform 1 from public.divvies g where g.id = new.group_id
    and not coalesce(g.isarchived,false)
    and divvy_recurrence_private.group_is_fixed(g.type::text,g.is_fixed)
    for share;
  if not found then
    raise exception 'This group does not allow recurrences' using errcode='42501';
  end if;
  return new;
end;
$$;
revoke all on function divvy_recurrence_private.require_eligible_group() from public, anon, authenticated;
create trigger recurring_require_eligible_group before insert or update
on public.divvy_expense_schedules for each row
execute function divvy_recurrence_private.require_eligible_group();

-- Return only a monthly allocation, never the underlying schedule/owner/details.
-- Personal mode: current calendar month for a live fixed group.
-- Closure mode: closing month (remaining dates) and the 11 following months, for an archived nonfixed group only.
create function public.divvy_project_recurrences(p_group uuid, p_closed boolean default false, p_month date default null)
returns table(month text, member_id uuid, amount_cents numeric)
language plpgsql stable security definer set search_path='' as $$
declare
  v_actor uuid := auth.uid();
  v_start date := date_trunc('month', statement_timestamp() at time zone 'America/Sao_Paulo')::date;
  v_end date;
  v_closed_at date;
begin
  if v_actor is null or not exists (
    select 1 from public.divvy_members m where m.divvy_id=p_group and m.user_id=v_actor
  ) then raise exception 'Membership required' using errcode='42501'; end if;
  if p_closed then
    if p_month is not null then raise exception 'Month not accepted in closure mode' using errcode='22023'; end if;
    if not exists (select 1 from public.divvies g where g.id=p_group and g.isarchived
      and not divvy_recurrence_private.group_is_fixed(g.type::text,g.is_fixed)) then return; end if;
    select ((g.endedat at time zone 'UTC') at time zone 'America/Sao_Paulo')::date into v_closed_at
    from public.divvies g where g.id=p_group;
    v_start := coalesce(least(v_closed_at,(statement_timestamp() at time zone 'America/Sao_Paulo')::date),
      (statement_timestamp() at time zone 'America/Sao_Paulo')::date);
    v_end := (date_trunc('month',v_start::timestamp) + interval '12 months')::date;
  else
    if p_month is not null then
      if p_month <> v_start then raise exception 'Only the current month may be projected' using errcode='22023'; end if;
      v_start := p_month;
    end if;
    if not exists (select 1 from public.divvies g where g.id=p_group and not coalesce(g.isarchived,false)
      and divvy_recurrence_private.group_is_fixed(g.type::text,g.is_fixed)) then return; end if;
    v_end := (v_start + interval '1 month')::date;
  end if;
  return query with recursive pending as (
    select s.amount_cents, s.participant_ids, s.frequency, s.every, s.start_on, s.next_on as due
    from public.divvy_expense_schedules s
    where s.group_id=p_group and s.active and s.next_on < v_end
      and (p_closed or v_actor=any(s.participant_ids))
      and exists (select 1 from public.divvy_members m where m.divvy_id=p_group and m.user_id=s.owner_id)
      and not exists (select 1 from unnest(s.participant_ids) as ids(id) where not exists (
        select 1 from public.divvy_members m where m.divvy_id=p_group and m.user_id=ids.id
      ))
  ), seeded as (
    select p.*, case p.frequency
      when 'daily' then p.due + greatest(0,(v_start-p.due)/p.every)*p.every
      when 'weekly' then p.due + greatest(0,(v_start-p.due)/(p.every*7))*p.every*7
      else p.due end as occurrence
    from pending p
  ), dates as (
    select s.amount_cents, s.participant_ids, s.frequency, s.every, s.start_on, s.occurrence from seeded s
    union all
    select d.amount_cents,d.participant_ids,d.frequency,d.every,d.start_on,n.due
    from dates d cross join lateral
      (select divvy_recurrence_private.next_date(d.start_on,d.occurrence,d.frequency,d.every) as due) n
    where n.due < v_end
  )
  select to_char(d.occurrence,'YYYY-MM'), p.id,
    sum(d.amount_cents/cardinality(d.participant_ids)
      + case when p.pos <= d.amount_cents%cardinality(d.participant_ids) then 1 else 0 end)
  from dates d cross join lateral (
    select u.id,row_number() over(order by u.id) as pos from unnest(d.participant_ids) as u(id)
  ) p
  where d.occurrence >= v_start and (p_closed or p.id=v_actor)
  group by to_char(d.occurrence,'YYYY-MM'),p.id
  order by 1,2;
end;
$$;
revoke all on function public.divvy_project_recurrences(uuid,boolean,date) from public, anon, authenticated, service_role;
grant execute on function public.divvy_project_recurrences(uuid,boolean,date) to authenticated;
create function public.divvy_personal_monthly_recurrences(p_month date)
returns table(group_id uuid, cents bigint)
language plpgsql stable security invoker set search_path='' as $$
begin
  if auth.uid() is null then raise exception 'Membership required' using errcode='42501'; end if;
  if p_month is distinct from date_trunc('month',statement_timestamp() at time zone 'America/Sao_Paulo')::date
    then raise exception 'Only the current month may be projected' using errcode='22023'; end if;
  return query
  select m.divvy_id,sum(t.amount_cents)::bigint from public.divvy_members m
    cross join lateral public.divvy_project_recurrences(m.divvy_id,false,p_month) t
    where m.user_id=auth.uid() group by m.divvy_id;
end;
$$;
revoke all on function public.divvy_personal_monthly_recurrences(date) from public, anon, authenticated, service_role;
grant execute on function public.divvy_personal_monthly_recurrences(date) to authenticated;
commit;
