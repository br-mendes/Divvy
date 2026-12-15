-- Runs only inside the disposable native PostgreSQL harness.
alter table public.expenses add column if not exists currency text default 'BRL';
\ir ../../supabase/migrations/20261215113001_validate_group_closure.sql
\ir ../../supabase/migrations/20261215163100_monthly_group_obligations.sql
begin;
-- Fixture grants mirror owner-only update rights without granting them in the migration.
grant update on public.divvies to authenticated;
alter table public.divvies enable row level security;
create policy fixture_close_owner on public.divvies for update to authenticated using(creatorid=auth.uid()) with check(creatorid=auth.uid());
create policy fixture_read_groups on public.divvies for select to authenticated using(public.divvy_in_group(id));
do $$
declare
  a constant uuid:='00000000-0000-0000-0000-000000000001';
  b constant uuid:='00000000-0000-0000-0000-000000000002';
  outsider constant uuid:='00000000-0000-0000-0000-000000000003';
  g constant uuid:='00000000-0000-0000-0000-000000001380';
  other_g constant uuid:='00000000-0000-0000-0000-000000000020';
  schedule constant uuid:='15000000-0000-0000-0000-000000000002';
  item constant uuid:='15000000-0000-0000-0000-000000000001';
  month_start date:=date_trunc('month',statement_timestamp() at time zone 'America/Sao_Paulo')::date;
begin
  if has_function_privilege('anon','public.divvy_dashboard_obligations(date)','EXECUTE') or
     has_function_privilege('anon','public.divvy_close_group(uuid)','EXECUTE') or
     has_function_privilege('authenticated','public.divvy_validate_group_closure()','EXECUTE') or
     has_function_privilege('service_role','public.divvy_validate_group_closure()','EXECUTE') then
    raise exception 'Unexpected function execution privilege';
  end if;
  insert into public.divvies(id,creatorid,name) values(g,a,'Fresh fixture group');
  insert into public.divvy_members(divvy_id,user_id,role) values(g,a,'owner'),(g,b,'member') on conflict do nothing;
  insert into public.expenses(id,divvyid,paidbyuserid,amount,category,description,date,currency)
  values(item,g,a,100,'other','Fixture expense',month_start,'BRL');
  insert into public.expensesplits values(item,b,99.99);
  begin
    update public.divvies set isarchived=true where id=g;
    raise exception 'Unbalanced group closed';
  exception when sqlstate 'PDC01' then null;
  end;
  if (select isarchived from public.divvies where id=g) then raise exception 'Failed closure changed group'; end if;

  update public.expensesplits set amountowed=100 where expenseid=item and participantuserid=b;
  update public.divvies set is_fixed=true where id=g;
  insert into public.divvy_expense_schedules(id,group_id,owner_id,description,category,amount_cents,participant_ids,frequency,every,start_on)
    values(schedule,g,a,'Fixture recurring','other',1001,array[a,b],'monthly',1,month_start);
  insert into public.divvy_settlement_payments(group_id,from_user_id,to_user_id,request_id,amount_cents,paid_on,status,decided_at,decided_by)
    values(g,b,a,gen_random_uuid(),4025,month_start,'confirmed',now(),a);
  insert into public.divvy_settlement_payments(group_id,from_user_id,to_user_id,request_id,amount_cents,paid_on)
    values(g,b,a,gen_random_uuid(),1000,month_start);

  perform set_config('test.uid',b::text,true);
  set local role authenticated;
  if not exists(select 1 from public.divvy_dashboard_obligations(month_start) d
      where d.group_id=g and d.booked_debt_cents=5975 and d.projected_cents=500) then
    raise exception 'Wrong personal balance, partial payment, or monthly allocation';
  end if;
  perform set_config('test.uid',outsider::text,true);
  if exists(select 1 from public.divvy_dashboard_obligations(month_start) d where d.group_id=g) then
    raise exception 'Another group was returned to an independent member';
  end if;
  perform set_config('test.uid',a::text,true);
  perform public.divvy_run_expense_schedule(g,schedule,month_start);
  perform set_config('test.uid',b::text,true);
  if not exists(select 1 from public.divvy_dashboard_obligations(month_start) d
      where d.group_id=g and d.booked_debt_cents=6475 and d.projected_cents=0) then
    raise exception 'Launched recurrence was missed or counted twice';
  end if;
  begin
    perform public.divvy_close_group(g);
    raise exception 'Ordinary member could close group';
  exception when insufficient_privilege then null; end;
  perform set_config('test.uid',a::text,true);
  if not exists(select 1 from public.divvy_close_group(g) c where c.id=g and c.isarchived) then
    raise exception 'Owner could not close a valid group with existing write permission';
  end if;
  reset role;
  if not (select isarchived from public.divvies where id=g) then raise exception 'Valid closure not persisted'; end if;
  perform set_config('test.uid',b::text,true);
  set local role authenticated;
  if exists(select 1 from public.divvy_dashboard_obligations(month_start) d where d.group_id=g) then
    raise exception 'Closed group remained in active dashboard';
  end if;
  reset role;
  if (select isarchived from public.divvies where id=other_g) then raise exception 'Another group was changed'; end if;
end $$;
rollback;
