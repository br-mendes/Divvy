-- All financial inputs and the permitted display roster share the same MVCC
-- snapshot. This read is caller-scoped, respects RLS and never falls back to
-- separate requests. No financial rows or history are rewritten.
begin;
set local lock_timeout = '5s';

create function public.divvy_balance_snapshot(
  p_group uuid, p_from date, p_to date, p_include_payments boolean
) returns jsonb
language plpgsql stable security invoker set search_path='' as $$
declare
  actor uuid := auth.uid();
  member_count integer;
  expense_count integer;
  split_count integer;
  confirmed_count integer := 0;
  pending_count integer := 0;
  roster jsonb;
  charges jsonb;
  allocations jsonb;
  confirmed jsonb := '[]'::jsonb;
  profiles jsonb := '[]'::jsonb;
begin
  -- Never authorize using the historical roster or the legacy membership mirror.
  if actor is null or p_group is null or not exists(
    select 1 from public.divvy_members m where m.divvy_id=p_group and m.user_id=actor
  ) then
    raise exception using errcode='42501',message='Active membership required';
  end if;
  if p_include_payments is null or (p_from is not null and p_to is not null and p_from>p_to)
     or (p_include_payments and (p_from is not null or p_to is not null))
     or (p_from is not null and (p_from<date '0001-01-01' or p_from>date '9999-12-31'))
     or (p_to is not null and (p_to<date '0001-01-01' or p_to>date '9999-12-31')) then
    raise exception using errcode='22023',message='Invalid balance period';
  end if;
  -- A timestamp with time zone has no civil-date contract here. Do not guess
  -- a zone or return an apparently complete but ambiguously bounded balance.
  if (p_from is not null or p_to is not null) and not exists(
    select 1 from pg_catalog.pg_attribute
    where attrelid='public.expenses'::regclass and attname='date' and not attisdropped
      and atttypid in ('date'::regtype,'timestamp without time zone'::regtype)
  ) then
    raise exception using errcode='P1542',message='Unsupported expense date type';
  end if;

  -- An active rejoin wins over its retained identity. Never expose a former
  -- member's current profile. The bounded union includes identities without
  -- expense entries so a currently empty group is still distinguishable.
  with active as materialized (
    select m.user_id,m.role::text from public.divvy_members m where m.divvy_id=p_group limit 1001
  ), members as (
    select a.user_id,a.role,false as former from active a
    union all
    select h.user_id,null::text,true from public.divvy_member_history h
    where h.divvy_id=p_group and not exists(select 1 from active a where a.user_id=h.user_id)
    limit 1001
  )
  select count(*)::integer,coalesce(jsonb_agg(to_jsonb(m) order by m.former,m.user_id),'[]'::jsonb)
  into member_count,roster from members m;
  if member_count>1000 then raise exception using errcode='P1541',message='Balance roster limit'; end if;

  select count(*)::integer,coalesce(jsonb_agg(to_jsonb(e) order by e.id),'[]'::jsonb)
  into expense_count,charges from (
    select e.id,e.paidbyuserid,case when abs(e.amount::numeric)<=90071992547409.91
      and e.amount::numeric=trunc(e.amount::numeric,2) then trim_scale(e.amount::numeric)::text else 'invalid' end as amount,
      case when e.currency='BRL' then 'BRL' else null end as currency
    from public.expenses e
    where e.divvyid=p_group and (p_from is null or e.date>=p_from) and (p_to is null or e.date<p_to+1)
    limit 1001
  ) e;
  if expense_count>1000 then raise exception using errcode='P1541',message='Balance expense limit'; end if;

  select count(*)::integer,coalesce(jsonb_agg(to_jsonb(s) order by s.expenseid,s.participantuserid),'[]'::jsonb)
  into split_count,allocations from (
    select s.expenseid,s.participantuserid,case when abs(s.amountowed::numeric)<=90071992547409.91
      and s.amountowed::numeric=trunc(s.amountowed::numeric,2) then trim_scale(s.amountowed::numeric)::text else 'invalid' end as amountowed
    from public.expensesplits s join public.expenses e on e.id=s.expenseid
    where e.divvyid=p_group and (p_from is null or e.date>=p_from) and (p_to is null or e.date<p_to+1)
    limit 20001
  ) s;
  if split_count>20000 then raise exception using errcode='P1541',message='Balance split limit'; end if;

  if p_include_payments then
    select count(*)::integer,coalesce(jsonb_agg(to_jsonb(p) order by p.id),'[]'::jsonb)
    into confirmed_count,confirmed from (
      select p.id,p.from_user_id,p.to_user_id,p.amount_cents from public.divvy_settlement_payments p
      where p.group_id=p_group and p.status='confirmed' limit 1001
    ) p;
    select count(*)::integer into pending_count from (
      select 1 from public.divvy_settlement_payments p
      where p.group_id=p_group and p.status='pending' limit 1001
    ) p;
    if confirmed_count>1000 or pending_count>1000 then
      raise exception using errcode='P1541',message='Balance payment limit';
    end if;
  end if;

  -- Display names are optional, respect profile RLS and remain in the same
  -- read snapshot. If unavailable, the API uses a non-sensitive UUID label.
  begin
    select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'name',
      left(coalesce(nullif(p.displayname,''),nullif(p.fullname,'')),256)) order by p.id),'[]'::jsonb)
    into profiles
    from public.userprofiles p join jsonb_to_recordset(roster) m(user_id uuid,former boolean)
      on m.user_id=p.id and not m.former;
  exception when insufficient_privilege or undefined_column then
    profiles := '[]'::jsonb;
  end;

  return jsonb_build_object(
    'divvyId',p_group,'userId',actor,'from',p_from,'to',p_to,'includesPayments',p_include_payments,
    'members',roster,'memberCount',member_count,'expenses',charges,'expenseCount',expense_count,
    'splits',allocations,'splitCount',split_count,'confirmed',confirmed,'confirmedCount',confirmed_count,
    'pendingCount',pending_count,'profiles',profiles
  );
end;
$$;
revoke all on function public.divvy_balance_snapshot(uuid,date,date,boolean) from public,anon,authenticated,service_role;
grant execute on function public.divvy_balance_snapshot(uuid,date,date,boolean) to authenticated;
commit;
