-- Already archived group financial mutation rejection, exact errors and
-- unchanged rows; exercise both privileged writes and ordinary member writes.
do $$
declare g constant uuid:='00000000-0000-0000-0000-000000000010';
 a constant uuid:='00000000-0000-0000-0000-000000000001';
 b constant uuid:='00000000-0000-0000-0000-000000000002';
 e constant uuid:='26000000-0000-0000-0000-000000000001';
 p constant uuid:='26000000-0000-0000-0000-000000000002';
 s constant uuid:='26000000-0000-0000-0000-000000000003';
 original_expense jsonb; original_split jsonb; original_period jsonb;
begin
 select to_jsonb(x) into original_expense from expenses x where id=e;
 select to_jsonb(x) into original_split from expensesplits x where expenseid=e;
 select to_jsonb(x) into original_period from divvy_periods x where id=p;
 update divvies set isarchived=true,is_fixed=false,endedat=statement_timestamp() at time zone 'UTC' where id=g;
 begin
   insert into expenses(divvyid,paidbyuserid,amount,category,description,date,currency)
   values(g,a,1,'other','invalid',current_date,'BRL');
   raise exception 'Archived expense insert permitted' using errcode='XX000';
 exception when sqlstate 'P0001' then null; end;
 begin update expenses set description='wrong' where id=e;
   raise exception 'Archived expense update permitted' using errcode='XX000';
 exception when sqlstate 'P0001' then null; end;
 begin update expenses set locked=true where id=e;
   raise exception 'Archived lock-only update permitted' using errcode='XX000';
 exception when sqlstate 'P0001' then null; end;
 begin delete from expenses where id=e;
   raise exception 'Archived expense delete permitted' using errcode='XX000';
 -- Fixture no cascade: actual guard must run before FK rejection.
 exception when sqlstate 'P0001' then null; end;
 begin insert into expensesplits values(e,b,0);
   raise exception 'Archived split insert permitted' using errcode='XX000';
 exception when sqlstate 'P0001' then null; end;
 begin update expensesplits set amountowed=9 where expenseid=e;
   raise exception 'Archived split update permitted' using errcode='XX000';
 exception when sqlstate 'P0001' then null; end;
 begin delete from expensesplits where expenseid=e;
   raise exception 'Archived split delete permitted' using errcode='XX000';
 exception when sqlstate 'P0001' then null; end;
 begin insert into divvy_periods(divvyid,period_from,period_to,status) values(g,'2021-01-01','2021-01-31','open');
   raise exception 'Archived empty period insert permitted' using errcode='XX000';
 exception when sqlstate 'P0001' then null; end;
 begin update divvy_periods set status='open' where id=p;
   raise exception 'Archived empty period update permitted' using errcode='XX000';
 exception when sqlstate 'P0001' then null; end;
 begin delete from divvy_periods where id=p;
   raise exception 'Archived empty period delete permitted' using errcode='XX000';
 exception when sqlstate 'P0001' then null; end;
 begin update divvy_expense_schedules set active=false where id=s;
   raise exception 'Archived schedule pause permitted' using errcode='XX000';
 exception when insufficient_privilege then null; end;
 begin update divvy_expense_schedules set active=true where id=s;
   raise exception 'Archived schedule no-op permitted' using errcode='XX000';
 exception when insufficient_privilege then null; end;
 begin delete from divvy_expense_schedules where id=s;
   raise exception 'Archived schedule delete permitted' using errcode='XX000';
 exception when insufficient_privilege then null; end;
 set local role authenticated;
 perform set_config('test.uid',a::text,true);
 begin perform divvy_change_period(g,'close','2021-01-01','2021-01-31');
   raise exception 'Archived empty period RPC close permitted' using errcode='XX000';
 exception when sqlstate 'P0001' then null; end;
 begin perform divvy_change_period(g,'reopen',null,null,p);
   raise exception 'Archived empty period RPC reopen permitted' using errcode='XX000';
 exception when sqlstate 'P0001' then null; end;
 begin update expenses set description='wrong' where id=e;
   raise exception 'Archived direct authenticated update allowed' using errcode='XX000';
 exception when sqlstate 'P0001' then null; end;
 if (select to_jsonb(x) from expenses x where id=e) is distinct from original_expense
   or (select to_jsonb(x) from expensesplits x where expenseid=e) is distinct from original_split
   or (select to_jsonb(x) from divvy_periods x where id=p) is distinct from original_period
   or not exists(select from divvy_expense_schedules where id=s and active)
   or (select count(*) from divvy_project_recurrences(g,true))<>24
   or (select sum(amount_cents) from divvy_project_recurrences(g,true))<>12012
   or (select count(*) from expense_attachments where divvyid=g)<>1
 then raise exception 'Archived financial reads differ'; end if;
 perform set_config('test.uid',b::text,true);
 if (select count(*) from expense_attachments where divvyid=g)<>1
 then raise exception 'Active member lost attachment metadata access'; end if;
 perform set_config('test.uid','00000000-0000-0000-0000-000000000003',true);
 if exists(select from expense_attachments where divvyid=g) or exists(select from expenses where id=e)
 then raise exception 'Outsider sees archived rows'; end if;
 reset role;
 perform set_config('test.uid','',true);
 -- Existing semantics still permit a pause in an open nonfixed group.
 update divvies set isarchived=false where id=g;
 perform set_config('test.uid',a::text,true);
 set local role authenticated;
 update divvy_expense_schedules set active=false where id=s;
 if not found then raise exception 'Open nonfixed pause was blocked'; end if;
 begin update divvy_expense_schedules set active=true where id=s;
 raise exception 'Open nonfixed resume was permitted' using errcode='XX000';
 exception when insufficient_privilege then null; end;
 reset role;
 perform set_config('test.uid','',true);
 -- Restore only synthetic test setup for subsequent race.
 update divvies set is_fixed=true where id=g;
 update divvy_expense_schedules set active=true where id=s;
end $$;
