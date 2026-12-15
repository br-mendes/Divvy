-- One stable snapshot for booked values and pending recurring allocations.
-- The application receives only the caller's balance and their own projected share.
begin;
create function public.divvy_dashboard_obligations(p_month date)
returns table(group_id uuid, group_name text, booked_debt_cents numeric, projected_cents numeric)
language plpgsql stable security definer set search_path='' set row_security=off as $$
declare actor uuid := auth.uid();
begin
  if actor is null then raise exception using errcode='42501',message='Membership required'; end if;
  if p_month is distinct from date_trunc('month',statement_timestamp() at time zone 'America/Sao_Paulo')::date then
    raise exception using errcode='22023',message='Only the current month may be projected';
  end if;
  return query
    with mine as materialized (
      select g.id, g.name::text from public.divvies g
      where not coalesce(g.isarchived,false) and exists (
        select 1 from public.divvy_members m where m.divvy_id=g.id and m.user_id=actor
      )
    ), expense_rows as materialized (
      select e.id,e.divvyid,e.paidbyuserid,e.amount::numeric as amount,e.currency
      from public.expenses e join mine on mine.id=e.divvyid
    ), splits as (
      select e.divvyid as gid,e.id,
        count(s.expenseid) as n,count(distinct s.participantuserid) as distinct_n,
        sum(s.amountowed::numeric) as split_total,
        sum(s.amountowed::numeric) filter (where s.participantuserid=actor) as actor_share,
        bool_or(s.expenseid is not null and (s.amountowed is null
          or s.amountowed::text in ('NaN','Infinity','-Infinity') or s.amountowed::numeric<0
          or s.amountowed::numeric<>trunc(s.amountowed::numeric,2)
          or not exists(select 1 from public.divvy_members m where m.divvy_id=e.divvyid and m.user_id=s.participantuserid))) as bad_split
      from expense_rows e left join public.expensesplits s on s.expenseid=e.id
      group by e.divvyid,e.id
    ), expense_totals as (
      select e.divvyid as gid,
        sum(coalesce(s.actor_share,0) - case when e.paidbyuserid=actor then e.amount else 0 end)*100 as actor_net,
        bool_or(e.currency is distinct from 'BRL' or e.amount is null
          or e.amount::text in ('NaN','Infinity','-Infinity') or e.amount<=0 or e.amount<>trunc(e.amount,2)
          or e.amount*100>9007199254740991 or s.n=0 or s.n<>s.distinct_n or s.bad_split
          or s.split_total is distinct from e.amount
          or not exists(select 1 from public.divvy_members m where m.divvy_id=e.divvyid and m.user_id=e.paidbyuserid)) as invalid
      from expense_rows e join splits s on s.gid=e.divvyid and s.id=e.id group by e.divvyid
    ), payments as (
      select sp.group_id as gid,
        sum(case when sp.to_user_id=actor then sp.amount_cents::numeric
          when sp.from_user_id=actor then -sp.amount_cents::numeric else 0 end) as actor_adjustment,
        bool_or(sp.amount_cents<=0 or sp.from_user_id=sp.to_user_id or not exists(
          select 1 from public.divvy_members m where m.divvy_id=sp.group_id and m.user_id=sp.from_user_id)
          or not exists(select 1 from public.divvy_members m where m.divvy_id=sp.group_id and m.user_id=sp.to_user_id)) as invalid
      from public.divvy_settlement_payments sp join mine on mine.id=sp.group_id
      where sp.status='confirmed' group by sp.group_id
    ), projection as (
      select t.group_id,t.cents from public.divvy_personal_monthly_recurrences(p_month) t
    )
    select mine.id, mine.name,
      case when coalesce(e.invalid,false) or coalesce(p.invalid,false) then null
        else trunc(greatest(0,coalesce(e.actor_net,0)+coalesce(p.actor_adjustment,0))) end,
      coalesce(r.cents,0)::numeric
    from mine left join expense_totals e on e.gid=mine.id left join payments p on p.gid=mine.id
    left join projection r on r.group_id=mine.id order by mine.id;
end;
$$;
revoke all on function public.divvy_dashboard_obligations(date) from public, anon, authenticated, service_role;
grant execute on function public.divvy_dashboard_obligations(date) to authenticated;
commit;
