-- Additive: old recurring_expenses and existing financial data are untouched.
begin;
set local lock_timeout = '5s';
create schema divvy_recurrence_private;
revoke all on schema divvy_recurrence_private from public, anon, authenticated;
grant usage on schema divvy_recurrence_private to authenticated;

create table public.divvy_expense_schedules (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.divvies(id) on delete cascade,
  owner_id uuid not null default auth.uid(),
  description text not null check (char_length(btrim(description)) between 1 and 200),
  category text not null check (char_length(btrim(category)) between 1 and 100),
  amount_cents bigint not null check (amount_cents between 1 and 999999999999),
  participant_ids uuid[] not null check (
    cardinality(participant_ids) between 1 and 100 and array_position(participant_ids,null) is null
  ),
  frequency text not null check (frequency in ('daily','weekly','monthly','yearly')),
  every smallint not null check (every between 1 and 52),
  start_on date not null check (start_on between date '2000-01-01' and date '9999-12-31'),
  next_on date not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index divvy_expense_schedules_owner_idx on public.divvy_expense_schedules(group_id,owner_id,active desc,next_on,id);
alter table public.divvy_expense_schedules enable row level security;
revoke all on public.divvy_expense_schedules from public, anon, authenticated;
grant select on public.divvy_expense_schedules to authenticated;
grant insert (group_id,description,category,amount_cents,participant_ids,frequency,every,start_on)
  on public.divvy_expense_schedules to authenticated;
grant update (active) on public.divvy_expense_schedules to authenticated;

create policy recurring_read on public.divvy_expense_schedules for select to authenticated
using (owner_id=(select auth.uid()) and exists (
  select 1 from public.divvy_members m where m.divvy_id=group_id and m.user_id=(select auth.uid())
));
create policy recurring_insert on public.divvy_expense_schedules for insert to authenticated
with check (
  owner_id=(select auth.uid())
  and exists (select 1 from public.divvy_members m where m.divvy_id=group_id and m.user_id=(select auth.uid()))
  and exists (select 1 from public.divvies g where g.id=group_id and not coalesce(g.isarchived,false))
  and start_on >= (statement_timestamp() at time zone 'America/Sao_Paulo')::date
  and cardinality(participant_ids) = (select count(distinct member_id) from unnest(participant_ids) as p(member_id))
  and not exists (
    select 1 from unnest(participant_ids) as p(member_id) where not exists (
      select 1 from public.divvy_members m where m.divvy_id=group_id and m.user_id=p.member_id
    )
  )
);
create policy recurring_pause on public.divvy_expense_schedules for update to authenticated
using (owner_id=(select auth.uid()) and exists (
  select 1 from public.divvy_members m where m.divvy_id=group_id and m.user_id=(select auth.uid())
))
with check (owner_id=(select auth.uid()) and exists (
  select 1 from public.divvy_members m where m.divvy_id=group_id and m.user_id=(select auth.uid())
) and exists (select 1 from public.divvies g where g.id=group_id and not coalesce(g.isarchived,false)));

create function divvy_recurrence_private.seed_schedule() returns trigger
language plpgsql set search_path='' as $$
begin
  new.next_on := new.start_on;
  return new;
end;
$$;
revoke all on function divvy_recurrence_private.seed_schedule() from public, anon, authenticated;
create trigger recurring_initial_date before insert on public.divvy_expense_schedules
for each row execute function divvy_recurrence_private.seed_schedule();

create function divvy_recurrence_private.next_date(p_anchor date,p_due date,p_freq text,p_every int) returns date
language plpgsql immutable strict set search_path='' as $$
declare month_start date; month_end date;
begin
  case p_freq
    when 'daily' then return p_due + p_every;
    when 'weekly' then return p_due + 7*p_every;
    when 'monthly' then
      month_start := (date_trunc('month',p_due::timestamp) + make_interval(months=>p_every))::date;
    when 'yearly' then
      month_start := (date_trunc('month',p_due::timestamp) + make_interval(years=>p_every))::date;
    else raise exception 'Invalid frequency' using errcode='22023';
  end case;
  month_end := (month_start + interval '1 month')::date - 1;
  return least(month_end,month_start + extract(day from p_anchor)::integer - 1);
end;
$$;
revoke all on function divvy_recurrence_private.next_date(date,date,text,int) from public, anon, authenticated;

-- Only the private helper can advance the cursor. It maintains the lock for the
-- outer transaction and has no financial writes. Do not expose this schema in PostgREST.
create function divvy_recurrence_private.claim(p_group uuid,p_schedule uuid,p_due date)
returns public.divvy_expense_schedules language plpgsql security definer set search_path='' as $$
declare
  actor uuid := auth.uid();
  s public.divvy_expense_schedules%rowtype;
begin
  if actor is null or not exists (
    select 1 from public.divvy_members m where m.divvy_id=p_group and m.user_id=actor
  ) then raise exception 'Membership required' using errcode='42501'; end if;

  select * into s from public.divvy_expense_schedules
  where id=p_schedule and group_id=p_group and owner_id=actor for update;
  if not found then raise exception 'Schedule not found' using errcode='P0002'; end if;

  if not exists (select 1 from public.divvies g where g.id=p_group and not coalesce(g.isarchived,false))
     or not s.active or p_due is distinct from s.next_on
     or p_due > (statement_timestamp() at time zone 'America/Sao_Paulo')::date then
    raise exception 'Schedule unavailable or already processed' using errcode='P0001';
  end if;

  update public.divvy_expense_schedules
     set next_on=divvy_recurrence_private.next_date(s.start_on,s.next_on,s.frequency,s.every)
   where id=s.id;
  return s;
end;
$$;
revoke all on function divvy_recurrence_private.claim(uuid,uuid,date) from public, anon, authenticated;
grant execute on function divvy_recurrence_private.claim(uuid,uuid,date) to authenticated;

-- SECURITY INVOKER: divvy_save_expense still uses the live user's permissions.
-- Any error (including closed month or invalid splits) rolls back the cursor too.
create function public.divvy_run_expense_schedule(p_group uuid,p_schedule uuid,p_due date) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare
  s public.divvy_expense_schedules%rowtype;
  splits jsonb;
begin
  s := divvy_recurrence_private.claim(p_group,p_schedule,p_due);
  select jsonb_agg(jsonb_build_object('userid',p.user_id,'amount_cents',
    s.amount_cents/cardinality(s.participant_ids)
    + case when p.pos<=s.amount_cents%cardinality(s.participant_ids) then 1 else 0 end
  ) order by p.pos) into splits
  from (
    select user_id,row_number() over(order by user_id) as pos
    from unnest(s.participant_ids) as ids(user_id)
  ) p;
  return public.divvy_save_expense(s.group_id,null,jsonb_build_object(
    'payer',s.owner_id,'cents',s.amount_cents,'date',p_due,'category',s.category,'description',s.description
  ),splits);
end;
$$;
revoke all on function public.divvy_run_expense_schedule(uuid,uuid,date) from public,anon,authenticated;
grant execute on function public.divvy_run_expense_schedule(uuid,uuid,date) to authenticated;
commit;
