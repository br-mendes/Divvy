-- Native PostgreSQL fixture only. This scenario never controls actual transfers.
\ir ../../supabase/migrations/20261215164200_require_confirmed_group_settlement.sql

begin;
grant update on public.divvies to authenticated;
alter table public.divvies enable row level security;
create policy fixture_settlement_owner on public.divvies for update to authenticated
using(creatorid=auth.uid()) with check(creatorid=auth.uid());
create policy fixture_settlement_read on public.divvies for select to authenticated using(public.divvy_in_group(id));

do $$
declare
  a constant uuid:='00000000-0000-0000-0000-000000000001';
  b constant uuid:='00000000-0000-0000-0000-000000000002';
  c constant uuid:='00000000-0000-0000-0000-000000000003';
  g constant uuid:='00000000-0000-0000-0000-000000001390';
  b_exp constant uuid:='15000000-0000-0000-0000-000000000061';
  c_exp constant uuid:='15000000-0000-0000-0000-000000000041';
  today date:=(now() at time zone 'America/Sao_Paulo')::date;
  b_pay uuid;
  c_pay uuid;
  stray uuid;
  n int;
begin
  if has_function_privilege('anon','public.divvy_validate_settlement_before_closure()','EXECUTE')
     or has_function_privilege('authenticated','public.divvy_validate_settlement_before_closure()','EXECUTE')
     or has_function_privilege('authenticated','public.divvy_lock_open_group_for_settlement()','EXECUTE') then
    raise exception 'Unexpected open execution permissions';
  end if;
  insert into public.divvies(id,creatorid,name) values(g,a,'Three independent participants');
  insert into public.divvy_members(divvy_id,user_id,role) values(g,a,'owner'),(g,b,'member'),(g,c,'member') on conflict do nothing;
  insert into public.expenses(id,divvyid,paidbyuserid,amount,category,description,date,currency) values
    (b_exp,g,b,60,'other','Expense paid by B',today,'BRL'),(c_exp,g,c,40,'other','Expense paid by C',today,'BRL');
  insert into public.expensesplits values(b_exp,a,60),(c_exp,a,40);
  set local role authenticated;
  perform set_config('test.uid',a::text,true);
  begin perform public.divvy_close_group(g); raise exception 'Closure accepted while two debts remain';
  exception when sqlstate 'PDS02' then null; end;

  insert into public.divvy_settlement_payments(group_id,to_user_id,request_id,amount_cents,paid_on)
    values(g,b,gen_random_uuid(),6000,today) returning id into b_pay;
  begin perform public.divvy_close_group(g); raise exception 'Closure accepted pending report to B';
  exception when sqlstate 'PDS01' then null; end;

  perform set_config('test.uid',c::text,true);
  begin
    update public.divvy_settlement_payments set status='confirmed' where id=b_pay;
    get diagnostics n=row_count;
    if n<>0 then raise exception 'C confirmed a payment belonging to B'; end if;
  exception when insufficient_privilege then null; end;
  perform set_config('test.uid',b::text,true);
  update public.divvy_settlement_payments set status='confirmed' where id=b_pay;
  if (select status from public.divvy_settlement_payments where id=b_pay) is distinct from 'confirmed'
    then raise exception 'B could not confirm received payment'; end if;

  perform set_config('test.uid',a::text,true);
  begin perform public.divvy_close_group(g); raise exception 'Closure accepted while C was still owed';
  exception when sqlstate 'PDS02' then null; end;
  insert into public.divvy_settlement_payments(group_id,to_user_id,request_id,amount_cents,paid_on)
    values(g,c,gen_random_uuid(),4000,today) returning id into c_pay;
  begin perform public.divvy_close_group(g); raise exception 'Closure accepted pending report to C';
  exception when sqlstate 'PDS01' then null; end;

  perform set_config('test.uid',c::text,true);
  update public.divvy_settlement_payments set status='confirmed' where id=c_pay;
  if (select status from public.divvy_settlement_payments where id=c_pay) is distinct from 'confirmed'
    then raise exception 'C could not confirm their payment'; end if;

  perform set_config('test.uid',a::text,true);
  insert into public.divvy_settlement_payments(group_id,to_user_id,request_id,amount_cents,paid_on)
    values(g,b,gen_random_uuid(),1,today) returning id into stray;
  begin perform public.divvy_close_group(g); raise exception 'Closure ignored pending record at zero balance';
  exception when sqlstate 'PDS01' then null; end;
  update public.divvy_settlement_payments set status='withdrawn' where id=stray;

  if not exists(select 1 from public.divvy_close_group(g) record where record.isarchived) then
    raise exception 'Final closure was not persisted after both confirmed payments';
  end if;
  begin
    insert into public.divvy_settlement_payments(group_id,to_user_id,request_id,amount_cents,paid_on)
      values(g,b,gen_random_uuid(),1,today);
    raise exception 'Archived group accepted a new payment';
  exception when insufficient_privilege then null; end;
  reset role;
end $$;
rollback;
