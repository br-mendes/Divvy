-- Every identity, row, monetary amount and object path is synthetic.
do $$
declare g constant uuid:='00000000-0000-0000-0000-000000000010';
 g2 constant uuid:='00000000-0000-0000-0000-000000000020';
 a constant uuid:='00000000-0000-0000-0000-000000000001';
 b constant uuid:='00000000-0000-0000-0000-000000000002';
 c constant uuid:='00000000-0000-0000-0000-000000000003';
 e constant uuid:='30500000-0000-0000-0000-000000000001';
 e2 uuid; req uuid; p uuid; token uuid; tag text; after_edit_tag text;
 b0 jsonb; b1 jsonb; b2 jsonb; b3 jsonb; b4 jsonb;
 c0 jsonb; c1 jsonb; c2 jsonb; before_history jsonb; after_history jsonb;
 receipt jsonb; changed integer; request_key uuid:=gen_random_uuid();
 path text:=g::text||'/'||e::text||'/receipt.pdf';
 split2 jsonb:=jsonb_build_array(jsonb_build_object('userid',a,'amount_cents',333));
 create_fields jsonb:=jsonb_build_object('cents',333,'category','other','description','Independent','date','2026-12-20');
begin
 -- Inspect ACLs and function contracts before attempting any writes.
 if has_function_privilege('anon','public.divvy_balance_snapshot(uuid,date,date,boolean)','EXECUTE') or
    has_function_privilege('anon','public.divvy_expense_csv_snapshot(uuid,date,date)','EXECUTE') or
    has_function_privilege('anon','public.divvy_read_expense_edit(uuid,uuid)','EXECUTE') or
    has_function_privilege('anon','public.divvy_update_expense_revision(uuid,uuid,text,jsonb,jsonb)','EXECUTE') or
    has_function_privilege('anon','public.divvy_invite_preview_receipt(uuid)','EXECUTE') or
    has_function_privilege('anon','public.divvy_redeem_invite_receipt(uuid,uuid)','EXECUTE') or
    has_function_privilege('authenticated','divvy_revision_private.bump_split_parent()','EXECUTE') or
    has_function_privilege('authenticated','divvy_departure_private.verify_removal_receipt()','EXECUTE') or
    has_table_privilege('authenticated','public.divvy_member_history','INSERT') then raise exception 'Unsafe combined grants'; end if;
 if exists(select from pg_proc where oid in
 ('public.divvy_balance_snapshot(uuid,date,date,boolean)'::regprocedure,
 'public.divvy_expense_csv_snapshot(uuid,date,date)'::regprocedure,
 'public.divvy_read_expense_edit(uuid,uuid)'::regprocedure)
 and (prosecdef or provolatile<>'s')) then raise exception 'Combined snapshot volatility or privilege contract'; end if;
 insert into divvy_members values(g,b,'member'),(g,c,'member');
 insert into expenses(id,divvyid,paidbyuserid,amount,category,description,date,currency)
 values(e,g,b,20.01,'other','Historical','2026-12-20','BRL');
 insert into expensesplits values(e,b,10),(e,a,10.01);
 set local role authenticated;
 perform set_config('test.uid',a::text,true);
 receipt:=divvy_create_expense_once(g,request_key,create_fields,split2);
 e2:=(receipt->>'id')::uuid;
 if divvy_create_expense_once(g,request_key,create_fields,split2) is distinct from receipt
 then raise exception 'Create idempotency lost after combined migrations'; end if;
 -- Exact BRL cent transfer settles the historical B expense.
 insert into divvy_settlement_payments(group_id,to_user_id,request_id,amount_cents,paid_on)
 values(g,b,gen_random_uuid(),1001,current_date) returning id into p;
 insert into expense_attachments(divvyid,expenseid,uploadedbyuserid,path)
 values(g,e,a,path);
 insert into storage.objects(bucket_id,name) values('expense-attachments',path);
 perform set_config('test.uid',b::text,true);
 update divvy_settlement_payments set status='confirmed' where id=p;
 if not exists(select from storage.objects where name=path) or not exists(select from expense_attachments where expenseid=e)
 then raise exception 'Active participant read missing'; end if;
 insert into divvy_requests(divvyid,type,requested_by,target_userid)
 values(g,'remove_member',b,c) returning id into req;
 if not exists(select from divvy_requests where id=req and receipt_verified)
 then raise exception 'Own verified receipt not visible'; end if;
 begin perform divvy_leave_group(g); raise exception 'Pending receipt not blocking departure';
 exception when sqlstate 'P1511' then null; end;
 perform set_config('test.uid',a::text,true);
 update divvy_requests set status='rejected',decided_by=a,decidedat=now() where id=req;
 get diagnostics changed=row_count;
 if changed<>1 then raise exception 'Decision receipt not confirmed'; end if;
 b0:=divvy_balance_snapshot(g,null,null,true); c0:=divvy_expense_csv_snapshot(g,null,null);
 before_history:=divvy_read_expense_edit(g,e);
 tag:=divvy_read_expense_edit(g,e2)#>>'{expense,revision}';
 if (b0->>'expenseCount')::integer<>2 or (b0->>'confirmedCount')::integer<>1 or (c0->>'count')::integer<>2
 or (select sum((x->>'amount')::numeric*100) from jsonb_array_elements(b0->'expenses') x)<>2334
 or (select sum((x->>'amount')::numeric*100) from jsonb_array_elements(c0->'rows') x)<>2334
 then raise exception 'Initial financial snapshot mismatch'; end if;
 -- Dated balances omit confirmed settlements; DATE bounds include both ends.
 if (divvy_balance_snapshot(g,'2026-12-20','2026-12-20',false)->>'expenseCount')::integer<>2
 or (divvy_expense_csv_snapshot(g,'2026-12-20','2026-12-20')->>'count')::integer<>2
 or divvy_balance_snapshot(g,'2026-12-20','2026-12-20',false)->'confirmed' <> '[]'::jsonb
 then raise exception 'Dated contracts disagree on canonical date'; end if;

 perform set_config('test.uid',b::text,true);
 if divvy_leave_group(g)->>'departed'<>'true' then raise exception 'Settled participant failed to leave'; end if;
 begin perform divvy_balance_snapshot(g,null,null,true); raise exception 'Former member balance read accepted';
 exception when insufficient_privilege then null; end;
 begin perform divvy_expense_csv_snapshot(g,null,null); raise exception 'Former member CSV read accepted';
 exception when sqlstate 'P1491' then null; end;
 if divvy_read_expense_edit(g,e) is not null or exists(select from storage.objects where name=path)
 or exists(select from expense_attachments where expenseid=e) or exists(select from divvy_requests where id=req)
 or is_divvy_member(g) then raise exception 'Former member retained access'; end if;

 perform set_config('test.uid',a::text,true);
 b1:=divvy_balance_snapshot(g,null,null,true); c1:=divvy_expense_csv_snapshot(g,null,null);
 if b1->'expenses' is distinct from b0->'expenses' or b1->'splits' is distinct from b0->'splits'
 or b1->'confirmed' is distinct from b0->'confirmed' or c1 is distinct from c0
 or (b1->>'memberCount')::integer<>3
 or (select count(*) from jsonb_array_elements(b1->'members') m where m->>'user_id'=b::text and m->>'former'='true')<>1
 or exists(select from jsonb_array_elements(b1->'profiles') m where m->>'id'=b::text)
 or divvy_read_expense_edit(g,e) is distinct from before_history
 or not exists(select from storage.objects where name=path) or not exists(select from expense_attachments where expenseid=e)
 then raise exception 'Historical snapshot changed or access lost after departure'; end if;
 begin
   perform divvy_update_expense_revision(g,e,before_history#>>'{expense,revision}','{"description":"forbidden"}',
     jsonb_build_array(jsonb_build_object('userid',b,'amount_cents',1000),jsonb_build_object('userid',a,'amount_cents',1001)));
   raise exception 'Historical participant edit accepted';
 exception when insufficient_privilege or invalid_parameter_value then null; end;
 if divvy_read_expense_edit(g,e) is distinct from before_history then raise exception 'Historical failure altered expense'; end if;
 -- An unrelated expense in the same live group can still be edited exactly.
 receipt:=divvy_update_expense_revision(g,e2,tag,'{"cents":544,"description":"Updated"}',
   jsonb_build_array(jsonb_build_object('userid',a,'amount_cents',544)));
 after_edit_tag:=receipt->>'revision';
 if after_edit_tag::bigint<=tag::bigint then raise exception 'CAS did not advance'; end if;
 begin perform divvy_update_expense_revision(g,e2,tag,'{"cents":333}',split2);
   raise exception 'Stale edit accepted';
 exception when sqlstate 'P1481' then null; end;
 b2:=divvy_balance_snapshot(g,null,null,true); c2:=divvy_expense_csv_snapshot(g,null,null);
 if (select sum((x->>'amount')::numeric*100) from jsonb_array_elements(b2->'expenses') x)<>2545
 or (select sum((x->>'amount')::numeric*100) from jsonb_array_elements(c2->'rows') x)<>2545
 or (select sum((x->>'amountowed')::numeric*100) from jsonb_array_elements(b2->'splits') x)<>2545
 or b2->'confirmed' is distinct from b0->'confirmed' then raise exception 'CAS did not reconcile with snapshots'; end if;

 receipt:=divvy_issue_invite_receipt(g,'test2@example.invalid'); token:=(receipt->>'token')::uuid;
 if receipt->>'divvyId'<>g::text or receipt->>'userId'<>a::text then raise exception 'Issue scope receipt wrong'; end if;
 perform set_config('test.uid',c::text,true);
 if divvy_invite_preview_receipt(token) is not null then raise exception 'Wrong invite account saw receipt'; end if;
 perform set_config('test.uid',b::text,true);
 if divvy_invite_preview_receipt(token)->>'divvyId'<>g::text then raise exception 'Invitation preview wrong'; end if;
 begin perform divvy_redeem_invite_receipt(token,g2); raise exception 'Mismatching reviewed group accepted';
 exception when sqlstate 'P1520' then null; end;
 if divvy_in_group(g) or divvy_invite_preview_receipt(token) is null
 then raise exception 'Wrong reviewed group mutated membership or consumed invitation'; end if;

 -- Close the group while B remains a former, fully settled financial identity.
 perform set_config('test.uid',a::text,true);
 if not exists(select from divvy_close_group(g)) then raise exception 'Historical closure denied'; end if;
 if not exists(select from divvies where id=g and isarchived) then raise exception 'Historical closure did not archive group'; end if;
 b3:=divvy_balance_snapshot(g,null,null,true);
 if b3->'expenses' is distinct from b2->'expenses' or b3->'splits' is distinct from b2->'splits'
 or b3->'confirmed' is distinct from b2->'confirmed' or divvy_expense_csv_snapshot(g,null,null) is distinct from c2
 then raise exception 'Archival changed money or CSV'; end if;
 begin perform divvy_update_expense_revision(g,e2,after_edit_tag,'{"cents":333}',split2);
 raise exception 'Archived edit accepted'; exception when sqlstate 'P0001' then null; end;
 begin update expensesplits set amountowed=0 where expenseid=e2 and participantuserid=a;
 raise exception 'Archived direct split accepted'; exception when sqlstate 'P0001' then null; end;
 begin perform divvy_change_period(g,'close','2025-03-01','2025-03-31');
 raise exception 'Archived empty period mutation accepted'; exception when sqlstate 'P0001' then null; end;
 if divvy_read_expense_edit(g,e2)#>>'{expense,revision}'<>after_edit_tag or divvy_expense_csv_snapshot(g,null,null) is distinct from c2
 then raise exception 'Rejected archive writes changed expense or CSV'; end if;
 if not exists(select from storage.objects where name=path) or not exists(select from expense_attachments where expenseid=e)
 then raise exception 'Archived owner lost attachment authorization'; end if;
 -- Existing invite policy allows a rejoin; forecast semantics remain separate.
 perform set_config('test.uid',b::text,true);
 receipt:=divvy_redeem_invite_receipt(token,g);
 if receipt->>'divvyId'<>g::text or receipt->>'userId'<>b::text or receipt->>'token'<>token::text
 then raise exception 'Acceptance receipt wrong'; end if;
 if divvy_invite_preview_receipt(token) is not null then raise exception 'Consumed invite preview still available'; end if;
 if not exists(select from storage.objects where name=path) or not exists(select from expense_attachments where expenseid=e)
 then raise exception 'Rejoin did not restore existing read access'; end if;
 perform set_config('test.uid',a::text,true);
 b4:=divvy_balance_snapshot(g,null,null,true);
 if b4->'expenses' is distinct from b2->'expenses' or b4->'splits' is distinct from b2->'splits'
 or b4->'confirmed' is distinct from b2->'confirmed' or (b4->>'memberCount')::integer<>3
 or (select count(*) from jsonb_array_elements(b4->'members') m where m->>'user_id'=b::text and m->>'former'='false')<>1
 or divvy_expense_csv_snapshot(g,null,null) is distinct from c2
 or (select count(*) from divvy_member_history where divvy_id=g and user_id=b)<>1
 then raise exception 'Rejoin duplicated or changed history'; end if;
 raise notice 'Combined history, verified request, CAS, archive, invite receipt, exact 2334->2545 cents and synthetic attachment authorization: PASS';
end $$;

-- Independently live group for competing writer + departure.
insert into divvy_members values('00000000-0000-0000-0000-000000000020','00000000-0000-0000-0000-000000000002','member');
insert into expenses(id,divvyid,paidbyuserid,amount,category,description,date,currency)
values('30500000-0000-0000-0000-000000000020','00000000-0000-0000-0000-000000000020',
'00000000-0000-0000-0000-000000000003',10,'other','Race','2026-12-20','BRL');
insert into expensesplits values('30500000-0000-0000-0000-000000000020','00000000-0000-0000-0000-000000000003',10);
