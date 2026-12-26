-- Only synthetic records in the disposable fixture.
do $$
declare a constant uuid:='00000000-0000-0000-0000-000000000001';
 b constant uuid:='00000000-0000-0000-0000-000000000002';
 c constant uuid:='00000000-0000-0000-0000-000000000003';
 g constant uuid:='00000000-0000-0000-0000-000000000010';
 other_group constant uuid:='00000000-0000-0000-0000-000000000020';
 historical constant uuid:='25000000-0000-0000-0000-000000000001';
 before jsonb; after jsonb; inv uuid;
begin
 if has_function_privilege('anon','public.divvy_expense_csv_snapshot(uuid,date,date)','EXECUTE') then
   raise exception 'Anon CSV execute granted';
 end if;
 insert into divvy_members values(g,b,'member');
 insert into expenses(id,divvyid,paidbyuserid,amount,category,description,date,currency,locked) values
 (historical,g,b,10.01,'other','Histórico',date '2026-12-14','BRL',null),
 ('25000000-0000-0000-0000-000000000002',g,a,1.02,'other','mais antigo',date '2026-12-13','BRL',false),
 ('25000000-0000-0000-0000-000000000003',other_group,c,50,'other','outro grupo',date '2026-12-14','BRL',true);
 insert into expensesplits values(historical,b,10.01),
 ('25000000-0000-0000-0000-000000000002',a,1.02),
 ('25000000-0000-0000-0000-000000000003',c,50);
 set local role authenticated;
 perform set_config('test.uid',a::text,true);
 before:=divvy_expense_csv_snapshot(g,null,null);
 if before->>'divvyId'<>g::text or before->>'userId'<>a::text or
    before->>'count'<>'2' or before->'rows'->0->>'id'<>historical::text or
    before->'rows'->0->>'amount'<>'10.01' or before->'rows'->0->'locked'<>'null'::jsonb or
    before->'rows'->1->>'description'<>'mais antigo' or before->'rows' @> '[{"description":"outro grupo"}]'::jsonb then
   raise exception 'Bad CSV envelope or order: %',before;
 end if;
 if divvy_expense_csv_snapshot(g,date '2026-12-14',date '2026-12-14')->>'count'<>'1' then
   raise exception 'Civil date boundaries wrong';
 end if;
 if divvy_expense_csv_snapshot(g,date '2026-12-15',null)->'rows'<>'[]'::jsonb then
   raise exception 'Recorded empty CSV not empty list';
 end if;
 begin perform divvy_expense_csv_snapshot(other_group,null,null);
  raise exception 'Cross-group CSV read'; exception when sqlstate 'P1491' then null; end;
 begin perform divvy_expense_csv_snapshot(g,date '2026-12-15',date '2026-12-14');
  raise exception 'Reversed dates accepted'; exception when sqlstate 'P1492' then null; end;
 perform set_config('test.uid',b::text,true);
 if divvy_expense_csv_snapshot(g,null,null)->'rows'<>before->'rows' then raise exception 'Member CSV mismatch'; end if;
 if divvy_leave_group(g)->>'departed'<>'true' then raise exception 'Historical departure failed'; end if;
 begin perform divvy_expense_csv_snapshot(g,null,null);
  raise exception 'Former member CSV access'; exception when sqlstate 'P1491' then null; end;
 perform set_config('test.uid',a::text,true);
 after:=divvy_expense_csv_snapshot(g,null,null);
 if after is distinct from before then raise exception 'Historical CSV changed after member departed'; end if;
 inv:=divvy_invite(g,'test2@example.invalid');
 perform set_config('test.uid',b::text,true);
 if divvy_redeem(inv) is distinct from g then raise exception 'Rejoin failed'; end if;
 if divvy_expense_csv_snapshot(g,null,null)->'rows'<>before->'rows' then raise exception 'Rejoin CSV duplicate or lost data'; end if;
 perform set_config('test.uid',a::text,true);
 if divvy_expense_csv_snapshot(g,null,null) is distinct from before then raise exception 'Current member CSV changed after rejoin'; end if;
 reset role;
 perform set_config('test.uid','',true);
end $$;

-- Bound row counts and raw byte size before aggregate serialization.
do $$
declare a constant uuid:='00000000-0000-0000-0000-000000000001';
 g constant uuid:='00000000-0000-0000-0000-000000000010';
 bulkdate constant date:='2026-12-16';
 limitdate constant date:='2026-12-17';
begin
 insert into expenses(divvyid,paidbyuserid,amount,category,description,date,currency)
 select g,a,1,'other','row '||n,bulkdate,'BRL' from generate_series(1,5000) n;
 insert into expenses(divvyid,paidbyuserid,amount,category,description,date,currency)
 values(g,a,1,'other',repeat('x',4194305),limitdate,'BRL');
 set local role authenticated;
 perform set_config('test.uid',a::text,true);
 if divvy_expense_csv_snapshot(g,bulkdate,bulkdate)->>'count'<>'5000' then raise exception '5000 rows rejected'; end if;
 begin perform divvy_expense_csv_snapshot(g,limitdate,limitdate);
  raise exception 'Raw size limit missing'; exception when sqlstate 'P1490' then null; end;
 reset role; perform set_config('test.uid','',true);
 insert into expenses(divvyid,paidbyuserid,amount,category,description,date,currency)
 values(g,a,1,'other','row 5001',bulkdate,'BRL');
 set local role authenticated; perform set_config('test.uid',a::text,true);
 begin perform divvy_expense_csv_snapshot(g,bulkdate,bulkdate);
  raise exception '5001 rows accepted'; exception when sqlstate 'P1490' then null; end;
 reset role; perform set_config('test.uid','',true);
end $$;
