-- Run immediately after confirmed-group-settlement.sql in the disposable harness.
begin;
grant select, update on public.divvies to authenticated;
alter table public.divvies enable row level security;
create policy multi_flow_owner on public.divvies for update to authenticated
  using(creatorid=auth.uid()) with check(creatorid=auth.uid());
create policy multi_flow_read on public.divvies for select to authenticated using(public.divvy_in_group(id));

do $$
declare
  payer constant uuid := '00000000-0000-0000-0000-000000000001';
  b constant uuid := '00000000-0000-0000-0000-000000000002';
  c constant uuid := '00000000-0000-0000-0000-000000000003';
  outsider constant uuid := '00000000-0000-0000-0000-000000000004';
  shared constant uuid := '00000000-0000-0000-0000-000000001470';
  unrelated constant uuid := '00000000-0000-0000-0000-000000001471';
  b_exp constant uuid := gen_random_uuid();
  c_exp constant uuid := gen_random_uuid();
  outsider_exp constant uuid := gen_random_uuid();
  date_brasilia date := (now() at time zone 'America/Sao_Paulo')::date;
  invite_b uuid; invite_c uuid;
  paid_b1 uuid; paid_b2 uuid; paid_c1 uuid; paid_c2 uuid;
  n int;
begin
  insert into public.userprofiles(id,email) values(outsider,'test4@example.invalid') on conflict do nothing;
  insert into public.divvies(id,creatorid,name) values
    (shared,payer,'Partilha principal'),(unrelated,outsider,'Partilha independente');
  insert into public.divvy_members(divvy_id,user_id,role) values
    (shared,payer,'owner'),(unrelated,outsider,'owner') on conflict do nothing;
  insert into public.expenses(id,divvyid,paidbyuserid,amount,category,description,date,currency)
    values(outsider_exp,unrelated,outsider,21,'other','Despesa independente',date_brasilia,'BRL');
  insert into public.expensesplits values(outsider_exp,outsider,21);

  set local role authenticated;
  perform set_config('test.uid',payer::text,true);
  invite_b := public.divvy_invite(shared,'test2@example.invalid');
  invite_c := public.divvy_invite(shared,'test3@example.invalid');

  perform set_config('test.uid',b::text,true);
  if public.divvy_invite_name(invite_b) is distinct from 'Partilha principal' then
    raise exception 'Preview showed wrong group';
  end if;
  if public.divvy_redeem(invite_b) is distinct from shared then raise exception 'B joined wrong group'; end if;
  perform set_config('test.uid',c::text,true);
  if public.divvy_redeem(invite_c) is distinct from shared then raise exception 'C joined wrong group'; end if;
  if (select count(*) from public.divvy_members where divvy_id=shared) <> 3
    or exists(select from public.divvies where id=unrelated)
    or exists(select from public.divvy_members where divvy_id=unrelated)
    or exists(select from public.expenses where divvyid=unrelated) then
    raise exception 'Joined member has incorrect group or roster scope';
  end if;
  reset role;

  insert into public.expenses(id,divvyid,paidbyuserid,amount,category,description,date,currency)
    values (b_exp,shared,b,60,'other','Despesa B',date_brasilia,'BRL'),
           (c_exp,shared,c,40,'other','Despesa C',date_brasilia,'BRL');
  insert into public.expensesplits values(b_exp,payer,60),(c_exp,payer,40);
  set local role authenticated;
  perform set_config('test.uid',outsider::text,true);
  if not exists(select from public.expenses where divvyid=unrelated)
    or exists(select from public.divvies where id=shared)
    or exists(select from public.divvy_members where divvy_id=shared)
    or exists(select from public.expenses where divvyid=shared)
    or exists(select from public.expensesplits where expenseid in (b_exp,c_exp)) then
    raise exception 'Independent member has incorrect group data scope';
  end if;

  perform set_config('test.uid',payer::text,true);
  insert into public.divvy_settlement_payments(group_id,to_user_id,request_id,amount_cents,paid_on)
    values(shared,b,gen_random_uuid(),2500,date_brasilia) returning id into paid_b1;
  insert into public.divvy_settlement_payments(group_id,to_user_id,request_id,amount_cents,paid_on)
    values(shared,c,gen_random_uuid(),1500,date_brasilia) returning id into paid_c1;
  begin perform public.divvy_close_group(shared); raise exception 'Closure accepted pending partial reports';
  exception when sqlstate 'PDS01' then null; end;

  perform set_config('test.uid',b::text,true);
  begin
    update public.divvy_settlement_payments set status='confirmed' where id=paid_c1;
    get diagnostics n = row_count;
    if n <> 0 then raise exception 'B confirmed a payment addressed to C'; end if;
  exception when insufficient_privilege then null; end;
  update public.divvy_settlement_payments set status='confirmed' where id=paid_b1;
  perform set_config('test.uid',c::text,true);
  update public.divvy_settlement_payments set status='confirmed' where id=paid_c1;

  perform set_config('test.uid',payer::text,true);
  if (select count(*) from public.divvy_settlement_payments where id in (paid_b1,paid_c1) and status='confirmed') <> 2 then
    raise exception 'Either recipient could not complete their confirmation';
  end if;
  begin perform public.divvy_close_group(shared); raise exception 'Closure ignored balances left after partials';
  exception when sqlstate 'PDS02' then null; end;

  insert into public.divvy_settlement_payments(group_id,to_user_id,request_id,amount_cents,paid_on)
    values(shared,b,gen_random_uuid(),3500,date_brasilia) returning id into paid_b2;
  insert into public.divvy_settlement_payments(group_id,to_user_id,request_id,amount_cents,paid_on)
    values(shared,c,gen_random_uuid(),2500,date_brasilia) returning id into paid_c2;
  perform set_config('test.uid',b::text,true);
  update public.divvy_settlement_payments set status='confirmed' where id=paid_b2;
  perform set_config('test.uid',payer::text,true);
  begin perform public.divvy_close_group(shared); raise exception 'Closure accepted without last recipient confirmation';
  exception when sqlstate 'PDS01' then null; end;
  perform set_config('test.uid',c::text,true);
  update public.divvy_settlement_payments set status='confirmed' where id=paid_c2;
  perform set_config('test.uid',payer::text,true);
  if not exists(select from public.divvy_close_group(shared) closed where closed.isarchived) then
    raise exception 'Closure did not return an archived group after four confirmed partial transfers';
  end if;
  if not exists(select from public.divvies where id=shared and isarchived) then
    raise exception 'Closure was not persisted after four confirmed partial transfers';
  end if;
  reset role;
end $$;
rollback;
