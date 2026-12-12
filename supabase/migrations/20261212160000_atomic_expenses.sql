-- Requires the reviewed Divvy schema. Keep all access subject to caller RLS.
begin;
set local lock_timeout = '5s';
create or replace function public.divvy_save_expense(
  p_group uuid, p_expense uuid, p_fields jsonb, p_splits jsonb
) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  actor uuid := auth.uid();
  previous public.expenses%rowtype;
  saved public.expenses%rowtype;
  payer uuid;
  cents numeric;
  expense_day date;
  total numeric;
  people integer;
  accepted integer;
  changed integer;
begin
  if actor is null or not exists (
    select 1 from public.divvy_members where divvy_id=p_group and user_id=actor
  ) then raise exception 'Membership required' using errcode='42501'; end if;

  if jsonb_typeof(p_fields) is distinct from 'object'
     or jsonb_typeof(p_splits) is distinct from 'array' then
    raise exception 'Invalid input' using errcode='22023';
  end if;
  if p_expense is not null then
    select * into previous from public.expenses
      where id=p_expense and divvyid=p_group for update;
    if not found then raise exception 'Expense not found' using errcode='P0002'; end if;
    if previous.locked then raise exception 'Locked' using errcode='P0001'; end if;
  end if;

  payer := coalesce((p_fields->>'payer')::uuid,previous.paidbyuserid,actor);
  cents := coalesce((p_fields->>'cents')::numeric,previous.amount*100);
  expense_day := coalesce((p_fields->>'date')::date,previous.date);
  if expense_day is null or cents is null or cents<=0 or cents<>trunc(cents)
     or cents>9007199254740991 or not exists (
       select 1 from public.divvy_members where divvy_id=p_group and user_id=payer
     ) then raise exception 'Invalid expense' using errcode='22023'; end if;

  if exists (select 1 from public.divvy_periods where divvyid=p_group and status='closed'
      and (expense_day between period_from and period_to
        or previous.date between period_from and period_to)) then
    raise exception 'Closed period' using errcode='P0001';
  end if;

  select count(distinct r.userid), sum(r.amount_cents),
    count(*) filter (where r.amount_cents >= 0 and r.amount_cents=trunc(r.amount_cents)
      and exists (select 1 from public.divvy_members m where m.divvy_id=p_group and m.user_id=r.userid))
    into people,total,accepted
    from jsonb_to_recordset(p_splits) as r(userid uuid,amount_cents numeric);
  if total is distinct from cents or people<>jsonb_array_length(p_splits) or accepted<>people then
    raise exception 'Invalid allocation' using errcode='22023';
  end if;

  if p_expense is null then
    insert into public.expenses(divvyid,paidbyuserid,amount,category,description,date)
      values(p_group,payer,cents/100,p_fields->>'category',p_fields->>'description',expense_day)
      returning * into saved;
  else
    update public.expenses set paidbyuserid=payer, amount=cents/100, date=expense_day,
      category=coalesce(p_fields->>'category',category),
      description=coalesce(p_fields->>'description',description),updatedat=now()
      where id=p_expense and divvyid=p_group returning * into saved;
    if not found then raise exception 'Update denied' using errcode='42501'; end if;
    delete from public.expensesplits where expenseid=p_expense;
    if exists (select 1 from public.expensesplits where expenseid=p_expense) then
      raise exception 'Incomplete replacement' using errcode='42501';
    end if;
  end if;

  insert into public.expensesplits(expenseid,participantuserid,amountowed)
    select saved.id,r.userid,r.amount_cents/100
    from jsonb_to_recordset(p_splits) as r(userid uuid,amount_cents numeric);
  get diagnostics changed = row_count;
  if changed<>people or saved.amount*100<>cents or
     (select sum(amountowed)*100 from public.expensesplits where expenseid=saved.id) is distinct from cents then
    raise exception 'Allocation mismatch' using errcode='22023';
  end if;
  return jsonb_build_object('id',saved.id,'divvyid',saved.divvyid,'paidbyuserid',saved.paidbyuserid,
    'date',saved.date,'amount',saved.amount,'category',saved.category,'description',saved.description);
end;
$$;
revoke all on function public.divvy_save_expense(uuid,uuid,jsonb,jsonb) from public,anon;
grant execute on function public.divvy_save_expense(uuid,uuid,jsonb,jsonb) to authenticated;
commit;
