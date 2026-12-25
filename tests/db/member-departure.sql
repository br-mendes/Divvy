-- Disposable fixture: all IDs, transfers and financial values are synthetic.
do $$
declare a constant uuid:='00000000-0000-0000-0000-000000000001';
 b constant uuid:='00000000-0000-0000-0000-000000000002';
 c constant uuid:='00000000-0000-0000-0000-000000000003';
 g constant uuid:='00000000-0000-0000-0000-000000000010';
 e constant uuid:='25000000-0000-0000-0000-000000000001';
 p uuid; s uuid; inv uuid; req uuid; legacy uuid; period_id uuid; today date:=current_date;
begin
 insert into divvy_members values(g,b,'member'),(g,c,'member');
 insert into expenses(id,divvyid,paidbyuserid,amount,category,description,date,currency) values(e,g,a,10,'other','history',today,'BRL');
 insert into expensesplits values(e,b,10);
 insert into expense_attachments(divvyid,expenseid,uploadedbyuserid,path) values(g,e,b,g::text||'/'||e::text||'/fixture.pdf');
 insert into expense_attachments(divvyid,divvy_id,expenseid,uploadedbyuserid,path)
 values(g,'00000000-0000-0000-0000-000000000020',e,b,g::text||'/'||e::text||'/bad.pdf');
 insert into expense_attachments(divvyid,expenseid,expense_id,uploadedbyuserid,path)
 values(g,e,'25000000-0000-0000-0000-000000000099',b,g::text||'/'||e::text||'/bad2.pdf');
 insert into expense_attachments(divvyid,expenseid,uploadedbyuserid,path)
 values(g,e,b,'00000000-0000-0000-0000-000000000020/'||e::text||'/bad3.pdf');
 insert into expense_categories(divvyid) values(g);
 insert into expense_categories(divvyid,divvy_id) values(g,'00000000-0000-0000-0000-000000000020');
 if has_function_privilege('anon','public.divvy_leave_group(uuid)','EXECUTE') or
    has_table_privilege('authenticated','public.divvy_members','DELETE') or
    has_table_privilege('authenticated','public.divvy_member_history','INSERT') then raise exception 'Unsafe privilege'; end if;
 set local role authenticated;
 perform set_config('test.uid',a::text,true);
 if (select count(*) from expense_attachments where divvyid=g)<>1 or
   (select count(*) from expense_categories where divvyid=g)<>1 then raise exception 'Scope alias access leak'; end if;
 if divvy_leave_group_status(g)->>'reason'<>'owner' then raise exception 'Owner status'; end if;
 begin perform divvy_leave_group(g); raise exception 'Owner could leave';
 exception when sqlstate 'P1510' then null; end;
 perform set_config('test.uid',b::text,true);
 if divvy_leave_group_status(g)->>'reason'<>'financial' then raise exception 'Nonzero status'; end if;
 begin perform divvy_leave_group(g); raise exception 'Unsettled member left';
 exception when sqlstate 'P1511' then null; end;
 insert into divvy_settlement_payments(group_id,to_user_id,request_id,amount_cents,paid_on)
 values(g,a,gen_random_uuid(),1000,today) returning id into p;
 perform set_config('test.uid',a::text,true);
 update divvy_settlement_payments set status='confirmed' where id=p;
 perform set_config('test.uid',b::text,true);
 if divvy_leave_group_status(g)->>'state'<>'eligible' then raise exception 'Settled member not eligible'; end if;
 insert into divvy_settlement_payments(group_id,to_user_id,request_id,amount_cents,paid_on)
 values(g,a,gen_random_uuid(),1,today) returning id into p;
 begin perform divvy_leave_group(g); raise exception 'Pending payment ignored';
 exception when sqlstate 'P1511' then null; end;
 update divvy_settlement_payments set status='withdrawn' where id=p;
 perform set_config('test.uid',a::text,true);
 insert into divvy_expense_schedules(group_id,description,category,amount_cents,participant_ids,frequency,every,start_on)
 values(g,'Monthly','other',100,array[a,b],'monthly',1,today+1) returning id into s;
 perform set_config('test.uid',b::text,true);
 begin perform divvy_leave_group(g); raise exception 'Active schedule ignored';
 exception when sqlstate 'P1511' then null; end;
 perform set_config('test.uid',a::text,true);
 update divvy_expense_schedules set active=false where id=s;
 reset role;
 perform set_config('test.uid','',true);
 insert into divvy_requests(divvyid,type,requested_by,target_userid) values(g,'remove_member',a,b) returning id into req;
 set local role authenticated;
 perform set_config('test.uid',b::text,true);
 begin perform divvy_leave_group(g); raise exception 'Pending request ignored';
 exception when sqlstate 'P1511' then null; end;
 reset role; perform set_config('test.uid','',true);
 update divvy_requests set status='rejected' where id=req;
 insert into payments(divvyid,from_userid,to_userid) values(g,a,b) returning id into legacy;
 set local role authenticated; perform set_config('test.uid',b::text,true);
 begin perform divvy_leave_group(g); raise exception 'Unreconciled manual payment ignored';
 exception when sqlstate 'P1511' then null; end;
 reset role; perform set_config('test.uid','',true);
 delete from payments where id=legacy;
 set local role authenticated; perform set_config('test.uid',b::text,true);
 if divvy_leave_group(g) is distinct from jsonb_build_object('divvyId',g,'userId',b,'departed',true)
 then raise exception 'Wrong departure receipt'; end if;
 if divvy_leave_group_status(g)->>'state'<>'left' or divvy_in_group(g) or
   exists(select from expenses where divvyid=g) or exists(select from divvy_member_history where divvy_id=g)
   or exists(select from divvies where id=g) or exists(select from divvymembers where divvyid=g)
   or exists(select from divvy_members where divvy_id=g) or exists(select from expense_categories where divvyid=g) or exists(select from expense_attachments where divvyid=g) or exists(select from divvy_settlement_payments where group_id=g)
 then raise exception 'Post-departure access or status incorrect'; end if;
 begin perform divvy_leave_group(g); raise exception 'Repeat returned false success';
 exception when insufficient_privilege then null; end;
 perform set_config('test.uid',c::text,true);
 if not exists(select from divvy_member_history where divvy_id=g and user_id=b)
    or not exists(select from expenses where id=e) or not exists(select from divvymembers where divvyid=g and userid=a)
    or (select count(*) from expense_attachments where divvyid=g)<>1 or (select count(*) from expense_categories where divvyid=g)<>1
 then raise exception 'Remaining member lost history'; end if;
 perform set_config('test.uid',a::text,true);
 if not exists(select 1 from divvy_dashboard_obligations(date_trunc('month',now() at time zone 'America/Sao_Paulo')::date)
    where group_id=g and booked_debt_cents=0) then raise exception 'Dashboard invalid after departure'; end if;
 begin update expenses set amount=11 where id=e; raise exception 'History edited';
 exception when insufficient_privilege then null; end;
 begin delete from expensesplits where expenseid=e; raise exception 'History deleted';
 exception when insufficient_privilege then null; end;
 begin insert into expensesplits values(e,c,0); raise exception 'Historic expense edited';
 exception when insufficient_privilege then null; end;
 begin insert into expenses(divvyid,paidbyuserid,amount,category,description,date,currency) values(g,b,1,'other','bad',today,'BRL');
 raise exception 'Former payer accepted'; exception when insufficient_privilege then null; end;
 begin update divvy_expense_schedules set active=true where id=s; raise exception 'Former schedule reactivated';
 exception when insufficient_privilege then null; end;
 begin insert into divvy_settlement_payments(group_id,to_user_id,request_id,amount_cents,paid_on)
 values(g,b,gen_random_uuid(),100,today); raise exception 'Former payment target accepted';
 exception when insufficient_privilege then null; end;
 period_id:=(divvy_change_period(g,'close',today,today)->>'id')::uuid;
 if not (select locked from expenses where id=e) then raise exception 'Historical period not locked'; end if;
 perform divvy_change_period(g,'reopen',null,null,period_id);
 if (select locked from expenses where id=e) then raise exception 'Historical period not reopened'; end if;
 if not exists(select from divvy_close_group(g)) then raise exception 'History prevented valid closure'; end if;
 inv:=divvy_invite(g,'test2@example.invalid');
 perform set_config('test.uid',b::text,true);
 if divvy_redeem(inv) is distinct from g then raise exception 'Rejoin failed'; end if;
 if not divvy_in_group(g) then raise exception 'Rejoin membership missing'; end if;
 if divvy_leave_group_status(g)->>'state'<>'eligible' then raise exception 'Stale left after rejoin'; end if;
 if (select count(*) from divvy_member_history where divvy_id=g and user_id=b)<>1 then raise exception 'History duplicating'; end if;
 reset role;
 perform set_config('test.uid','',true);
 if not exists(select from divvymembers where divvyid=g and userid=b)
 or not exists(select from expensesplits where expenseid=e and participantuserid=b and amountowed=10)
 then raise exception 'History or mirror lost'; end if;
end;
$$;

-- An administrator who is not the creator remains eligible for self-departure.
do $$
declare a constant uuid:='00000000-0000-0000-0000-000000000001';
 b constant uuid:='00000000-0000-0000-0000-000000000002';
 c constant uuid:='00000000-0000-0000-0000-000000000003';
 g constant uuid:='00000000-0000-0000-0000-000000000020';
 inv uuid; credit uuid;
begin
 insert into divvy_members values(g,a,'admin'),(g,b,'member');
 insert into expenses(divvyid,paidbyuserid,amount,category,description,date,currency)
 values(g,a,0.01,'other','one cent',current_date,'BRL') returning id into credit;
 insert into expensesplits values(credit,b,0.01);
 set local role authenticated; perform set_config('test.uid',a::text,true);
 begin perform divvy_leave_group(g); raise exception 'Credit of one cent ignored';
 exception when sqlstate 'P1511' then null; end;
 reset role; perform set_config('test.uid','',true);
 delete from expensesplits where expenseid=credit;
 delete from expenses where id=credit;
 set local role authenticated; perform set_config('test.uid',a::text,true);
 inv:=divvy_invite(g,'test2@example.invalid');
 if divvy_leave_group_status(g)->>'state'<>'eligible' then raise exception 'Admin blocked'; end if;
 if divvy_leave_group(g)->>'departed'<>'true' then raise exception 'Nonowner admin failed'; end if;
 perform set_config('test.uid',b::text,true);
 begin perform divvy_redeem(inv); raise exception 'Departed issuer invite redeemed';
 exception when insufficient_privilege then null; end;
 if is_divvy_admin_or_creator(g,c) is true or is_divvy_member(g,c) is true
    then raise exception 'Other-membership oracle'; end if;
 reset role; perform set_config('test.uid','',true);
 if exists(select 1 from divvymembers where divvyid=g and userid=a) then raise exception 'Stale mirror'; end if;
end $$;
