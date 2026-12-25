-- Only used on the disposable member-departure fixture.
do $$
declare a constant uuid:='00000000-0000-0000-0000-000000000001';
 b constant uuid:='00000000-0000-0000-0000-000000000002';
 c constant uuid:='00000000-0000-0000-0000-000000000003';
 g constant uuid:='00000000-0000-0000-0000-000000000010';
 g2 constant uuid:='00000000-0000-0000-0000-000000000020';
 e uuid; raw jsonb; rev text; newrev text; receipt jsonb; f jsonb;
 s jsonb:=jsonb_build_array(jsonb_build_object('userid',a,'amount_cents',500),
   jsonb_build_object('userid',b,'amount_cents',500));
 request uuid:=gen_random_uuid();
begin
 insert into divvy_members values(g,b,'member');
 f:=jsonb_build_object('cents',1000,'category','other','description','original','date',current_date);
 set local role authenticated;
 perform set_config('test.uid',a::text,true);
 receipt:=divvy_create_expense_once(g,request,f,s);
 e:=(receipt->>'id')::uuid;
 if divvy_create_expense_once(g,request,f,s) is distinct from receipt then raise exception 'idempotency changed'; end if;
 raw:=divvy_read_expense_edit(g,e);
 rev:=raw#>>'{expense,revision}';
 if rev::bigint < 1 or raw#>>'{expense,amount}'<>'10' or (raw->>'count')::integer<>2
  or raw#>>'{splits,0,userid}'<>a::text or raw#>>'{splits,1,userid}'<>b::text then raise exception 'invalid snapshot'; end if;
 if divvy_read_expense_edit(g2,e) is not null then raise exception 'wrong-group read'; end if;
 begin perform divvy_save_expense(g,e,'{}',s); raise exception 'blind public edit accepted';
 exception when sqlstate 'P1480' then null; end;
 begin perform divvy_update_expense_revision(g,e,'0','{}',s); raise exception 'invalid revision accepted';
 exception when invalid_parameter_value then null; end;
 receipt:=divvy_update_expense_revision(g,e,rev,'{"description":"changed"}',s);
 newrev:=receipt->>'revision';
 if newrev::bigint<=rev::bigint or divvy_read_expense_edit(g,e)#>>'{expense,description}'<>'changed' then
   raise exception 'edit receipt did not advance'; end if;
 begin perform divvy_update_expense_revision(g,e,rev,'{"description":"stale"}',s); raise exception 'stale edit accepted';
 exception when sqlstate 'P1481' then null; end;
 begin perform divvy_update_expense_revision(g,e,newrev,'{"description":"failed"}',
   jsonb_build_array(jsonb_build_object('userid',a,'amount_cents',666),jsonb_build_object('userid',b,'amount_cents',334)));
   raise exception 'injected split accepted'; exception when check_violation then null; end;
 if divvy_read_expense_edit(g,e)#>>'{expense,revision}'<>newrev
    or divvy_read_expense_edit(g,e)#>>'{expense,description}'<>'changed' then raise exception 'failed edit changed snapshot'; end if;
 update expensesplits set amountowed=amountowed where expenseid=e and participantuserid=a;
 rev:=divvy_read_expense_edit(g,e)#>>'{expense,revision}';
 if rev::bigint<=newrev::bigint then raise exception 'direct split did not invalidate tag'; end if;
 begin perform divvy_update_expense_revision(g,e,newrev,'{}',s); raise exception 'stale after split accepted';
 exception when sqlstate 'P1481' then null; end;
 update expenses set revision=1 where id=e;
 if (divvy_read_expense_edit(g,e)#>>'{expense,revision}')::bigint<=rev::bigint then raise exception 'revision reset accepted'; end if;
 update expenses set locked=null where id=e;
 raw:=divvy_read_expense_edit(g,e);
 if raw#>'{expense,locked}' is distinct from 'null'::jsonb then raise exception 'unknown lock hidden'; end if;
 begin perform divvy_update_expense_revision(g,e,raw#>>'{expense,revision}','{}',s); raise exception 'unknown lock accepted';
 exception when sqlstate 'P0001' then null; end;
 update expenses set locked=false where id=e;
 perform set_config('test.uid',c::text,true);
 if divvy_read_expense_edit(g,e) is not null then raise exception 'outsider read'; end if;
 begin perform divvy_update_expense_revision(g,e,rev,'{}',s); raise exception 'outsider edit';
 exception when insufficient_privilege then null; end;
 reset role;
 perform set_config('test.uid','',true);
 if has_function_privilege('anon','public.divvy_read_expense_edit(uuid,uuid)','EXECUTE') or
    has_function_privilege('anon','public.divvy_update_expense_revision(uuid,uuid,text,jsonb,jsonb)','EXECUTE') then raise exception 'anon grant'; end if;
end $$;
-- Fixed identifiers for a real two-session edit race.
insert into expenses(id,divvyid,paidbyuserid,amount,category,description,date,currency)
values('25500000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000010',
'00000000-0000-0000-0000-000000000001',10,'other','race',current_date,'BRL');
insert into expensesplits values('25500000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001',10);
-- History remains readable, but cannot be modified while a former member is
-- referenced. Period metadata may still lock/reopen that history and bump tag.
do $$
declare g constant uuid:='25500000-0000-0000-0000-000000000010';
 a constant uuid:='00000000-0000-0000-0000-000000000001';
 b constant uuid:='00000000-0000-0000-0000-000000000002';
 e uuid; period_id uuid; invite uuid; schedule_id uuid; generated uuid; before jsonb; saved jsonb;
 f jsonb:=jsonb_build_object('cents',1000,'category','other','description','historical','date',current_date);
 s jsonb:=jsonb_build_array(jsonb_build_object('userid',b,'amount_cents',1000));
 due date:=(statement_timestamp() at time zone 'America/Sao_Paulo')::date;
begin
 insert into divvies(id,creatorid,name,is_fixed,type) values(g,a,'Revision history',true,'trip');
 insert into divvy_members values(g,b,'member');
 set local role authenticated;
 perform set_config('test.uid',b::text,true);
 e:=(divvy_save_expense(g,null,f,s)->>'id')::uuid;
 before:=divvy_read_expense_edit(g,e);
 if divvy_leave_group(g)->>'departed'<>'true' then raise exception 'Expected leave'; end if;
 if divvy_read_expense_edit(g,e) is not null then raise exception 'Former user can read'; end if;
 perform set_config('test.uid',a::text,true);
 if divvy_read_expense_edit(g,e) is distinct from before then raise exception 'History changed on leave'; end if;
 begin perform divvy_update_expense_revision(g,e,before#>>'{expense,revision}','{"description":"unsafe"}',s);
   raise exception 'Former participant edit allowed';
 exception when insufficient_privilege or invalid_parameter_value then null; end;
 period_id:=(divvy_change_period(g,'close',current_date,current_date)->>'id')::uuid;
 saved:=divvy_read_expense_edit(g,e);
 if saved#>>'{expense,locked}'<>'true' or (saved#>>'{expense,revision}')::bigint <= (before#>>'{expense,revision}')::bigint
 then raise exception 'Historical lock revision not advanced'; end if;
 perform divvy_change_period(g,'reopen',null,null,period_id);
 saved:=divvy_read_expense_edit(g,e);
 if saved#>>'{expense,locked}'<>'false' or saved->'splits' is distinct from before->'splits'
 then raise exception 'Historical reopen changed allocation'; end if;
 invite:=divvy_invite(g,'test2@example.invalid');
 perform set_config('test.uid',b::text,true);
 if divvy_redeem(invite) is distinct from g then raise exception 'Rejoin failed'; end if;
 if divvy_read_expense_edit(g,e) is distinct from saved
 then raise exception 'Rejoin changed revision or lost access'; end if;
 -- The original recurring RPC still creates through the four-argument helper.
 perform set_config('test.uid',a::text,true);
 insert into divvy_expense_schedules(group_id,description,category,amount_cents,participant_ids,frequency,every,start_on)
 values(g,'Recurring revision','other',101,array[a,b],'monthly',1,due) returning id into schedule_id;
 generated:=(divvy_run_expense_schedule(g,schedule_id,due)->>'id')::uuid;
 if divvy_read_expense_edit(g,generated)#>>'{expense,amount}'<>'1.01'
   or (divvy_read_expense_edit(g,generated)->>'count')::integer<>2 then raise exception 'Recurring creation lost'; end if;
end $$;
