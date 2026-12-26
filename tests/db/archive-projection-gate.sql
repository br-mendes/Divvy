-- The exact candidate migrations are installed. Rehearse in a disposable
-- database; this intentionally observes the unchanged legacy forecast rule,
-- not an assertion that the product owner approved either rule.
do $$
declare a constant uuid:='00000000-0000-0000-0000-000000000001';
 b constant uuid:='00000000-0000-0000-0000-000000000002';
 c constant uuid:='00000000-0000-0000-0000-000000000003';
 d constant uuid:='00000000-0000-0000-0000-000000000004';
 g constant uuid:='00000000-0000-0000-0000-000000000010';
 g2 constant uuid:='00000000-0000-0000-0000-000000000020';
 today date:=(statement_timestamp() at time zone 'America/Sao_Paulo')::date;
 s uuid;
 e uuid; token uuid; token2 uuid; token3 uuid;
 before_rows jsonb; after_new_rows jsonb; after_rejoin_rows jsonb;
 ledger jsonb; ledger_now jsonb; csv jsonb; forecast2 jsonb; forecast2_rejoin jsonb;
 schedules_saved jsonb; schedules_after jsonb;
begin
 set local role authenticated; perform set_config('test.uid',a::text,true);
 if not divvy_in_group(g) then raise exception 'Owner membership missing'; end if;
 -- Book and settle a real synthetic expense between continuing members.
 e:=(divvy_save_expense(g,null,jsonb_build_object('payer',a,'cents',2001,'date',today,'category','other','description','Liquidada'),
      jsonb_build_array(jsonb_build_object('userid',a,'amount_cents',1000),jsonb_build_object('userid',c,'amount_cents',1001)))->>'id')::uuid;
 perform set_config('test.uid',c::text,true);
 insert into divvy_settlement_payments(group_id,to_user_id,request_id,amount_cents,paid_on)
 values(g,a,gen_random_uuid(),1001,today);
 perform set_config('test.uid',a::text,true);
 update divvy_settlement_payments set status='confirmed' where group_id=g and amount_cents=1001;
 update divvies set is_fixed=false,type='trip' where id=g;
 if not exists(select from divvy_close_group(g)) then raise exception 'Settled legacy group failed to close'; end if;
 ledger:=divvy_balance_snapshot(g,null,null,true);
 csv:=divvy_expense_csv_snapshot(g,null,null);
 if (ledger->>'expenseCount')::int<>1 or ledger->>'confirmedCount'<>'1' or (csv->>'count')::int<>1
 then raise exception 'Archive ledger fixture mismatch'; end if;
 select coalesce(jsonb_agg(to_jsonb(p) order by p.month,p.member_id),'[]'::jsonb) into before_rows
 from divvy_project_recurrences(g,true) p;
 if jsonb_array_length(before_rows)<>12 or (select sum((p->>'amount_cents')::numeric) from jsonb_array_elements(before_rows) p)<>12012
 then raise exception 'Expected initial R$120,12 forecast, got %',before_rows; end if;
 select jsonb_agg(to_jsonb(q) order by q.id) into schedules_saved from divvy_expense_schedules q where group_id=g;
 token:=(divvy_issue_invite_receipt(g,'test4@example.invalid')->>'token')::uuid;
 perform set_config('test.uid',d::text,true);
 if divvy_redeem_invite_receipt(token,g)->>'divvyId'<>g::text then raise exception 'New join receipt missing'; end if;
 perform set_config('test.uid',a::text,true);
 select coalesce(jsonb_agg(to_jsonb(p) order by p.month,p.member_id),'[]'::jsonb) into after_new_rows
 from divvy_project_recurrences(g,true) p;
 if after_new_rows is distinct from before_rows then raise exception 'New member without rule altered projection'; end if;
 ledger_now:=divvy_balance_snapshot(g,null,null,true);
 if ledger_now->'expenses' is distinct from ledger->'expenses' or
    ledger_now->'splits' is distinct from ledger->'splits' or
    ledger_now->'confirmed' is distinct from ledger->'confirmed' or
    ledger_now->'pendingCount' is distinct from ledger->'pendingCount' or
    divvy_expense_csv_snapshot(g,null,null) is distinct from csv
 then raise exception 'New member changed booked finance'; end if;
 raise notice 'Archived forecast after unrelated new member: 12 rows, 12012 cents (unchanged)';
 perform set_config('test.uid',b::text,true);
 begin perform divvy_project_recurrences(g,true); raise exception 'Legacy former read accepted';
 exception when insufficient_privilege then null; end;
 perform set_config('test.uid',a::text,true);
 token2:=(divvy_issue_invite_receipt(g,'test2@example.invalid')->>'token')::uuid;
 perform set_config('test.uid',b::text,true);
 if divvy_redeem_invite_receipt(token2,g)->>'divvyId'<>g::text then raise exception 'Legacy rejoin receipt missing'; end if;
 -- No money or recurrence mutation is performed by the invite. It only
 -- restores the current-roster eligibility of an existing legacy rule.
 perform set_config('test.uid',a::text,true);
 select coalesce(jsonb_agg(to_jsonb(p) order by p.month,p.member_id),'[]'::jsonb) into after_rejoin_rows
 from divvy_project_recurrences(g,true) p;
 if jsonb_array_length(after_rejoin_rows)<>24 or
    (select sum((p->>'amount_cents')::numeric) from jsonb_array_elements(after_rejoin_rows) p)<>24144
 then raise exception 'Known mutable forecast no longer reproduced: %',after_rejoin_rows; end if;
 ledger_now:=divvy_balance_snapshot(g,null,null,true);
 select jsonb_agg(to_jsonb(q) order by q.id) into schedules_after from divvy_expense_schedules q where group_id=g;
 if ledger_now->'expenses' is distinct from ledger->'expenses' or
    ledger_now->'splits' is distinct from ledger->'splits' or
    ledger_now->'confirmed' is distinct from ledger->'confirmed' or
    ledger_now->'pendingCount' is distinct from ledger->'pendingCount' or
    divvy_expense_csv_snapshot(g,null,null) is distinct from csv or schedules_after is distinct from schedules_saved
 then raise exception 'Legacy rejoin changed booked finance or schedule'; end if;
 raise notice 'Legacy archived rejoin changed forecast 12012→24144 cents (12→24 rows); booked expense, splits, transfer, CSV and schedules unchanged';
 begin update divvy_expense_schedules set active=false where group_id=g and owner_id=a;
 raise exception 'Archived schedule mutation accepted'; exception when insufficient_privilege then null; end;
 reset role; perform set_config('test.uid','',true);

 -- Approved departure after migration cannot create this legacy state:
 -- active schedule blocks; after an explicit pause B can leave with retained
 -- identity; archived rejoin restores current access, not the paused rule.
 insert into divvy_members values(g2,b,'member');
 set local role authenticated; perform set_config('test.uid',c::text,true);
 insert into divvy_expense_schedules(group_id,description,category,amount_cents,participant_ids,frequency,every,start_on)
 values(g2,'Tem B','other',1001,array[b],'monthly',1,today) returning id into s;
 insert into divvy_expense_schedules(group_id,description,category,amount_cents,participant_ids,frequency,every,start_on)
 values(g2,'Tem C','other',1001,array[c],'monthly',1,today);
 perform set_config('test.uid',b::text,true);
 if divvy_leave_group_status(g2)->>'state'<>'blocked' then raise exception 'Active recurrence not blocking status'; end if;
 begin perform divvy_leave_group(g2); raise exception 'Active recurrence did not block departure';
 exception when sqlstate 'P1511' then null; end;
 perform set_config('test.uid',c::text,true);
 update divvy_expense_schedules set active=false where id=s;
 perform set_config('test.uid',b::text,true);
 if divvy_leave_group(g2)->>'departed'<>'true' then raise exception 'Approved departure receipt wrong'; end if;
 if divvy_in_group(g2) or is_divvy_member(g2) or divvy_leave_group_status(g2)->>'state'<>'left'
 then raise exception 'Approved departure membership wrong'; end if;
 if exists(select from divvy_member_history where divvy_id=g2) then raise exception 'Former history read leaked'; end if;
 begin insert into divvy_members values(g2,b,'member'); raise exception 'Historical identity granted membership';
 exception when insufficient_privilege then null; end;
 begin insert into divvy_member_history(divvy_id,user_id) values(g,b); raise exception 'History direct insert accepted';
 exception when insufficient_privilege then null; end;
 begin perform divvy_project_recurrences(g2,false); raise exception 'History granted projection access';
 exception when insufficient_privilege then null; end;
 begin perform divvy_balance_snapshot(g2,null,null,true); raise exception 'History granted balance access';
 exception when insufficient_privilege then null; end;
 begin perform divvy_save_expense(g2,null,jsonb_build_object('payer',b,'cents',1,'date',today,'category','other','description','bad'),
      jsonb_build_array(jsonb_build_object('userid',b,'amount_cents',1)));
 raise exception 'History granted expense write'; exception when insufficient_privilege then null; end;
 begin perform divvy_issue_invite_receipt(g2,'test2@example.invalid'); raise exception 'History granted invitation write';
 exception when insufficient_privilege then null; end;
 perform set_config('test.uid',c::text,true);
 if (select count(*) from divvy_member_history where divvy_id=g2 and user_id=b)<>1
 then raise exception 'Historical identity missing'; end if;
 begin update divvy_expense_schedules set active=true where id=s;
 raise exception 'Former rule reactivated'; exception when insufficient_privilege then null; end;
 update divvies set is_fixed=false,type='trip' where id=g2;
 if not exists(select from divvy_close_group(g2)) then raise exception 'Approved-history group failed to close'; end if;
 select coalesce(jsonb_agg(to_jsonb(p) order by p.month,p.member_id),'[]'::jsonb) into forecast2
 from divvy_project_recurrences(g2,true) p;
 if jsonb_array_length(forecast2)<>12 or (select sum((p->>'amount_cents')::numeric) from jsonb_array_elements(forecast2) p)<>12012
 then raise exception 'Wrong approved history forecast'; end if;
 token3:=(divvy_issue_invite_receipt(g2,'test2@example.invalid')->>'token')::uuid;
 perform set_config('test.uid',d::text,true);
 if divvy_invite_preview_receipt(token3) is not null then raise exception 'Wrong address invite visible'; end if;
 begin perform divvy_redeem_invite_receipt(token3,g2); raise exception 'Wrong account accepted';
 exception when insufficient_privilege then null; end;
 perform set_config('test.uid',b::text,true);
 if divvy_redeem_invite_receipt(token3,g2)->>'divvyId'<>g2::text then raise exception 'Explicit invite receipt failed'; end if;
 if not divvy_in_group(g2) then raise exception 'Explicit invite failed to restore access'; end if;
 perform set_config('test.uid',c::text,true);
 select coalesce(jsonb_agg(to_jsonb(p) order by p.month,p.member_id),'[]'::jsonb) into forecast2_rejoin
 from divvy_project_recurrences(g2,true) p;
 if forecast2_rejoin is distinct from forecast2 or (select count(*) from divvy_member_history where divvy_id=g2 and user_id=b)<>1
 or (select count(*) from divvy_members where divvy_id=g2 and user_id=b)<>1
 or exists(select from divvy_expense_schedules where id=s and active)
 then raise exception 'Approved-history rejoin changed projection or duplicated identity'; end if;
 raise notice 'Approved departure blocks active rule, paused departure/rejoin retains 12012 cents, historical record grants no write or current membership';
 reset role; perform set_config('test.uid','',true);
end $$;
