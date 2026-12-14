-- Runs only after the disposable recurrence fixture has added divvies.isarchived.
\ir ../../supabase/migrations/20261214155638_divvy_settlement_payments.sql
begin;
set local role authenticated;
do $$
declare
  a constant uuid := '00000000-0000-0000-0000-000000000001';
  b constant uuid := '00000000-0000-0000-0000-000000000002';
  outsider constant uuid := '00000000-0000-0000-0000-000000000003';
  g constant uuid := '00000000-0000-0000-0000-000000000010';
  request constant uuid := '20000000-0000-0000-0000-000000000001';
  p uuid; cancel_id uuid; reject_id uuid; actual_date date:=(now() at time zone 'America/Sao_Paulo')::date;
begin
  if has_table_privilege('anon','public.divvy_settlement_payments','SELECT') then raise exception 'Anonymous access'; end if;
  perform set_config('test.uid',a::text,true);
  insert into divvy_settlement_payments(group_id,to_user_id,request_id,amount_cents,paid_on)
    values(g,b,request,3199,actual_date) returning id into p;
  if not exists(select 1 from divvy_settlement_payments where id=p and status='pending' and from_user_id=a) then raise exception 'Incorrect payer or status'; end if;
  begin
    insert into divvy_settlement_payments(group_id,to_user_id,request_id,amount_cents,paid_on)
      values(g,b,request,3199,actual_date);
    raise exception 'Duplicated request';
  exception when unique_violation then null; end;
  begin
    insert into divvy_settlement_payments(group_id,to_user_id,request_id,amount_cents,paid_on)
      values(g,outsider,gen_random_uuid(),199,actual_date);
    raise exception 'Accepted non-member';
  exception when insufficient_privilege then null; end;
  begin
    insert into divvy_settlement_payments(group_id,to_user_id,request_id,amount_cents,paid_on)
      values(g,b,gen_random_uuid(),199,actual_date+1);
    raise exception 'Accepted a future payment';
  exception when insufficient_privilege then null; end;
  begin
    update divvy_settlement_payments set status='confirmed' where id=p;
    raise exception 'Payer confirmed own report';
  exception when insufficient_privilege then null; end;
  begin
    update divvy_settlement_payments set amount_cents=1 where id=p;
    raise exception 'Amount is editable';
  exception when insufficient_privilege then null; end;
  perform set_config('test.uid',outsider::text,true);
  if exists(select 1 from divvy_settlement_payments where id=p) then raise exception 'Other group can see report'; end if;
  update divvy_settlement_payments set status='confirmed' where id=p;
  if found then raise exception 'Other group confirmed'; end if;
  perform set_config('test.uid',b::text,true);
  update divvy_settlement_payments set status='confirmed' where id=p;
  if not found then raise exception 'Recipient could not confirm'; end if;
  if not exists(select 1 from divvy_settlement_payments where id=p and status='confirmed' and decided_by=b and decided_at is not null)
    then raise exception 'Incorrect confirmation audit'; end if;
  update divvy_settlement_payments set status='confirmed' where id=p;
  if found then raise exception 'Confirmed item updated again'; end if;
  perform set_config('test.uid',a::text,true);
  insert into divvy_settlement_payments(group_id,to_user_id,request_id,amount_cents,paid_on)
    values(g,b,gen_random_uuid(),100,actual_date) returning id into cancel_id;
  update divvy_settlement_payments set status='withdrawn' where id=cancel_id;
  insert into divvy_settlement_payments(group_id,to_user_id,request_id,amount_cents,paid_on)
    values(g,b,gen_random_uuid(),200,actual_date) returning id into reject_id;
  perform set_config('test.uid',b::text,true);
  update divvy_settlement_payments set status='rejected' where id=reject_id;
  if (select sum(amount_cents) from divvy_settlement_payments where group_id=g and status='confirmed')<>3199 then
    raise exception 'Terminal states affected confirmed total';
  end if;
  if not exists(select 1 from divvy_settlement_payments where id=cancel_id and status='withdrawn' and decided_by=a)
     or not exists(select 1 from divvy_settlement_payments where id=reject_id and status='rejected' and decided_by=b)
     then raise exception 'Missing terminal state audit'; end if;
end;
$$;
rollback;
