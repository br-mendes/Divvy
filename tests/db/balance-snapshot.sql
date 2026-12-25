-- Run after member-departure-fixture.sql and the two migrations in this
-- dedicated synthetic cluster. All values and identities are test fixtures.
alter table public.userprofiles add column fullname text,add column displayname text;
update public.userprofiles set displayname='Pessoa '||right(id::text,1);
grant select(id,fullname,displayname) on public.userprofiles to authenticated;
alter table public.userprofiles enable row level security;
create policy fixture_profile_read on public.userprofiles for select to authenticated using(id=auth.uid());

do $$
declare a constant uuid:='00000000-0000-0000-0000-000000000001';
 b constant uuid:='00000000-0000-0000-0000-000000000002';
 c constant uuid:='00000000-0000-0000-0000-000000000003';
 g constant uuid:='00000000-0000-0000-0000-000000000010';
 other_group constant uuid:='00000000-0000-0000-0000-000000000020';
 e constant uuid:='25000000-0000-0000-0000-000000000001';
 before_exit jsonb; after_exit jsonb; rejoined jsonb; bounded jsonb; inv uuid; expense_id uuid;
begin
 if has_function_privilege('anon','public.divvy_balance_snapshot(uuid,date,date,boolean)','EXECUTE')
    or has_function_privilege('service_role','public.divvy_balance_snapshot(uuid,date,date,boolean)','EXECUTE')
    or not has_function_privilege('authenticated','public.divvy_balance_snapshot(uuid,date,date,boolean)','EXECUTE')
    or exists(select 1 from pg_proc where oid='public.divvy_balance_snapshot(uuid,date,date,boolean)'::regprocedure
      and (prosecdef or provolatile<>'s'))
 then raise exception 'Snapshot ACL or MVCC contract incorrect'; end if;
 insert into divvy_members values(g,b,'member'),(g,c,'member');
 insert into expenses(id,divvyid,paidbyuserid,amount,category,description,date,currency)
 values(e,g,b,20.01,'other','history','2026-12-01','BRL');
 insert into expensesplits values(e,b,10),(e,a,10.01);
 -- Both edges of the inclusive civil date filter and both excluded neighbours.
 for day_offset in -1..31 loop
   if day_offset in (-1,30,31) then
     insert into expenses(divvyid,paidbyuserid,amount,category,description,date,currency)
     values(g,a,1.01,'other','date edge',date '2026-12-01'+day_offset,'BRL') returning id into expense_id;
     insert into expensesplits values(expense_id,a,1.01);
   end if;
 end loop;
 insert into expenses(divvyid,paidbyuserid,amount,category,description,date,currency)
 values(other_group,c,99.99,'other','outside scope','2026-12-01','BRL') returning id into expense_id;
 insert into expensesplits values(expense_id,c,99.99);
 -- Use canonical authenticated transitions. Only confirmed impacts balance;
 -- a pending transfer not involving B must not turn the historical row into a debt.
 set local role authenticated; perform set_config('test.uid',a::text,true);
 insert into divvy_settlement_payments(group_id,to_user_id,request_id,amount_cents,paid_on)
 values(g,b,gen_random_uuid(),1001,current_date);
 insert into divvy_settlement_payments(group_id,to_user_id,request_id,amount_cents,paid_on)
 values(g,c,gen_random_uuid(),100,current_date);
 insert into divvy_settlement_payments(group_id,to_user_id,request_id,amount_cents,paid_on)
 values(g,c,gen_random_uuid(),200,current_date);
 update divvy_settlement_payments set status='withdrawn' where group_id=g and amount_cents=200;
 perform set_config('test.uid',b::text,true);
 update divvy_settlement_payments set status='confirmed' where group_id=g and amount_cents=1001;
 perform set_config('test.uid',a::text,true);
 before_exit:=divvy_balance_snapshot(g,null,null,true);
 if before_exit->>'divvyId'<>g::text or before_exit->>'userId'<>a::text
    or (before_exit->>'memberCount')::int<>3 or (before_exit->>'expenseCount')::int<>4
    or (before_exit->>'splitCount')::int<>5 or (before_exit->>'confirmedCount')::int<>1
    or (before_exit->>'pendingCount')::int<>1 or before_exit->'includesPayments'<>'true'::jsonb
    or not exists(select from jsonb_array_elements(before_exit->'expenses') x
      where x->>'id'=e::text and x->'amount'='"20.01"'::jsonb)
 then raise exception 'Wrong initial snapshot: %',before_exit; end if;
 bounded:=divvy_balance_snapshot(g,'2026-12-01','2026-12-31',false);
 if (bounded->>'expenseCount')::int<>2 or (bounded->>'splitCount')::int<>3
    or bounded->'confirmed'<>'[]'::jsonb or (bounded->>'pendingCount')::int<>0
 then raise exception 'Date edges or payment exclusion wrong: %',bounded; end if;
 begin perform divvy_balance_snapshot(g,'2026-12-01',null,true); raise exception 'Dated payment input accepted';
 exception when invalid_parameter_value then null; end;
 begin perform divvy_balance_snapshot(g,'2026-12-31','2026-12-01',false); raise exception 'Reversed dates accepted';
 exception when invalid_parameter_value then null; end;
 begin perform divvy_balance_snapshot(other_group,null,null,false); raise exception 'Other group accepted';
 exception when insufficient_privilege then null; end;
 perform set_config('test.uid',b::text,true);
 if divvy_leave_group(g)->>'departed'<>'true' then raise exception 'Expected eligible member to leave'; end if;
 begin perform divvy_balance_snapshot(g,null,null,true); raise exception 'Former actor can read snapshot';
 exception when insufficient_privilege then null; end;
 perform set_config('test.uid',a::text,true);
 after_exit:=divvy_balance_snapshot(g,null,null,true);
 if after_exit->'expenses' is distinct from before_exit->'expenses'
    or after_exit->'splits' is distinct from before_exit->'splits'
    or after_exit->'confirmed' is distinct from before_exit->'confirmed'
    or after_exit->'pendingCount' is distinct from before_exit->'pendingCount'
    or (after_exit->>'memberCount')::int<>3
    or not exists(select from jsonb_array_elements(after_exit->'members') m
      where m->>'user_id'=b::text and m->'former'='true'::jsonb and m->'role'='null'::jsonb)
    or exists(select from jsonb_array_elements(after_exit->'profiles') p where p->>'id'=b::text)
 then raise exception 'Exit changed finance or leaked profile: %',after_exit; end if;
 inv:=divvy_invite(g,'test2@example.invalid');
 perform set_config('test.uid',b::text,true);
 if divvy_redeem(inv) is distinct from g then raise exception 'Rejoin failed'; end if;
 perform set_config('test.uid',a::text,true);
 rejoined:=divvy_balance_snapshot(g,null,null,true);
 if rejoined is distinct from before_exit then raise exception 'Rejoin changed snapshot: %',rejoined; end if;
 perform set_config('test.uid','',true);
 begin perform divvy_balance_snapshot(g,null,null,true); raise exception 'Unauthenticated actor accepted';
 exception when insufficient_privilege then null; end;
 reset role;
end $$;
-- Fixture proof: no policy bypass even when the actor's own row is hidden.
begin;
create policy fixture_hide_actor on public.divvy_members as restrictive for select to authenticated
 using(user_id<>'00000000-0000-0000-0000-000000000001');
set local role authenticated;
select set_config('test.uid','00000000-0000-0000-0000-000000000001',true);
do $$begin
 begin perform divvy_balance_snapshot('00000000-0000-0000-0000-000000000010',null,null,true);
 raise exception 'Restricted actor accepted'; exception when insufficient_privilege then null; end;
end$$;
rollback;

-- Exact inclusive limits tested with real rows in a separate synthetic group.
-- These transactions are rolled back before the concurrent-read test.
begin;
do $$
declare a constant uuid:='00000000-0000-0000-0000-000000000001';
 g constant uuid:='25000000-0000-0000-0000-000000000010'; snap jsonb;
begin
 insert into divvies(id,creatorid,name) values(g,a,'Cap test');
 insert into expenses(divvyid,paidbyuserid,amount,category,description,date,currency)
 select g,a,1,'other','cap',current_date,'BRL' from generate_series(1,1000);
 insert into expensesplits select id,a,1 from expenses where divvyid=g;
 set local role authenticated; perform set_config('test.uid',a::text,true);
 snap:=divvy_balance_snapshot(g,null,null,false);
 if (snap->>'expenseCount')::int<>1000 then raise exception 'Exact expense cap rejected'; end if;
 reset role; perform set_config('test.uid','',true);
 insert into expenses(divvyid,paidbyuserid,amount,category,description,date,currency)
 values(g,a,1,'other','cap+1',current_date,'BRL');
 set local role authenticated; perform set_config('test.uid',a::text,true);
 begin perform divvy_balance_snapshot(g,null,null,false); raise exception 'Oversize expenses accepted';
 exception when sqlstate 'P1541' then null; end;
 reset role; perform set_config('test.uid','',true);
end $$;
rollback;

begin;
do $$
declare a constant uuid:='00000000-0000-0000-0000-000000000001';
 b constant uuid:='00000000-0000-0000-0000-000000000002';
 g constant uuid:='25000000-0000-0000-0000-000000000010'; snap jsonb;
begin
 insert into divvies(id,creatorid,name) values(g,a,'Cap test');
 insert into divvy_members values(g,b,'member');
 insert into divvy_settlement_payments(group_id,from_user_id,to_user_id,request_id,amount_cents,paid_on)
 select g,a,b,gen_random_uuid(),1,current_date from generate_series(1,1000);
 insert into divvy_settlement_payments(group_id,from_user_id,to_user_id,request_id,amount_cents,paid_on,status,decided_at,decided_by)
 select g,a,b,gen_random_uuid(),1,current_date,'confirmed',now(),b from generate_series(1,1000);
 set local role authenticated; perform set_config('test.uid',a::text,true);
 snap:=divvy_balance_snapshot(g,null,null,true);
 if (snap->>'pendingCount')::int<>1000 or (snap->>'confirmedCount')::int<>1000 then raise exception 'Exact payment cap rejected'; end if;
 reset role; perform set_config('test.uid','',true);
 insert into divvy_settlement_payments(group_id,from_user_id,to_user_id,request_id,amount_cents,paid_on)
 values(g,a,b,gen_random_uuid(),2,current_date);
 set local role authenticated; perform set_config('test.uid',a::text,true);
 begin perform divvy_balance_snapshot(g,null,null,true); raise exception 'Oversize pending payments accepted';
 exception when sqlstate 'P1541' then null; end;
 snap:=divvy_balance_snapshot(g,current_date,current_date,false);
 if (snap->>'pendingCount')::int<>0 then raise exception 'Date filter read pending payments'; end if;
 reset role; perform set_config('test.uid','',true);
 delete from divvy_settlement_payments where group_id=g and amount_cents=2;
 insert into divvy_settlement_payments(group_id,from_user_id,to_user_id,request_id,amount_cents,paid_on,status,decided_at,decided_by)
 values(g,a,b,gen_random_uuid(),2,current_date,'confirmed',now(),b);
 set local role authenticated; perform set_config('test.uid',a::text,true);
 begin perform divvy_balance_snapshot(g,null,null,true); raise exception 'Oversize confirmed payments accepted';
 exception when sqlstate 'P1541' then null; end;
 reset role; perform set_config('test.uid','',true);
end $$;
rollback;

begin;
do $$
declare a constant uuid:='00000000-0000-0000-0000-000000000001';
 g constant uuid:='25000000-0000-0000-0000-000000000010'; snap jsonb;
begin
 insert into divvies(id,creatorid,name) values(g,a,'Cap test');
 insert into userprofiles(id,email) select md5('cap-member'||i)::uuid,'cap-'||i||'@example.invalid' from generate_series(1,1000) i;
 insert into divvy_members
 select g,md5('cap-member'||i)::uuid,'member' from generate_series(1,999) i;
 set local role authenticated; perform set_config('test.uid',a::text,true);
 snap:=divvy_balance_snapshot(g,null,null,false);
 if (snap->>'memberCount')::int<>1000 then raise exception 'Exact member cap rejected'; end if;
 reset role; perform set_config('test.uid','',true);
 insert into divvy_members values(g,md5('cap-member1000')::uuid,'member');
 set local role authenticated; perform set_config('test.uid',a::text,true);
 begin perform divvy_balance_snapshot(g,null,null,false); raise exception 'Oversize roster accepted';
 exception when sqlstate 'P1541' then null; end;
 reset role; perform set_config('test.uid','',true);
end $$;
rollback;

begin;
do $$
declare a constant uuid:='00000000-0000-0000-0000-000000000001';
 g constant uuid:='25000000-0000-0000-0000-000000000010'; extra_id uuid; snap jsonb;
begin
 insert into divvies(id,creatorid,name) values(g,a,'Cap test');
 insert into userprofiles(id,email) select md5('split-member'||i)::uuid,'split-'||i||'@example.invalid' from generate_series(1,20) i;
 insert into divvy_members select g,md5('split-member'||i)::uuid,'member' from generate_series(1,20) i;
 insert into expenses(divvyid,paidbyuserid,amount,category,description,date,currency)
 select g,a,0.20,'other','cap',current_date,'BRL' from generate_series(1,1000);
 insert into expensesplits
 select e.id,md5('split-member'||i)::uuid,0.01 from expenses e
 cross join generate_series(1,20) i where e.divvyid=g;
 set local role authenticated; perform set_config('test.uid',a::text,true);
 snap:=divvy_balance_snapshot(g,null,null,false);
 if (snap->>'splitCount')::int<>20000 then raise exception 'Exact split cap rejected'; end if;
 reset role; perform set_config('test.uid','',true);
 select id into extra_id from expenses where divvyid=g limit 1;
 insert into expensesplits values(extra_id,a,0);
 set local role authenticated; perform set_config('test.uid',a::text,true);
 begin perform divvy_balance_snapshot(g,null,null,false); raise exception 'Oversize splits accepted';
 exception when sqlstate 'P1541' then null; end;
 reset role; perform set_config('test.uid','',true);
end $$;
rollback;
