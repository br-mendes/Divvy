-- Synthetic actors from member-departure-fixture.sql, no real account or mail.
do $$
declare a constant uuid:='00000000-0000-0000-0000-000000000001';
 b constant uuid:='00000000-0000-0000-0000-000000000002';
 c constant uuid:='00000000-0000-0000-0000-000000000003';
 g constant uuid:='00000000-0000-0000-0000-000000000010';
 other_group constant uuid:='00000000-0000-0000-0000-000000000020';
 old_token uuid; token uuid; issuer_token uuid; result jsonb; historical uuid;
begin
 if has_function_privilege('anon','public.divvy_invite_preview_receipt(uuid)','EXECUTE') or
    has_function_privilege('anon','public.divvy_issue_invite_receipt(uuid,text)','EXECUTE') or
    has_function_privilege('anon','public.divvy_redeem_invite_receipt(uuid,uuid)','EXECUTE') or
    has_table_privilege('authenticated','public.divvyinvites','SELECT') then raise exception 'Unsafe invitation privileges'; end if;
 set local role authenticated;
 perform set_config('test.uid',a::text,true);
 result:=divvy_issue_invite_receipt(g,'Test2@example.invalid');
 old_token:=(result->>'token')::uuid;
 if result<>jsonb_build_object('token',old_token,'userId',a,'divvyId',g,'email','test2@example.invalid') then
  raise exception 'Wrong issuance envelope';
 end if;
 result:=divvy_issue_invite_receipt(g,' test2@example.invalid ');
 token:=(result->>'token')::uuid;
 if token=old_token then raise exception 'Reissue no longer rotates token'; end if;
 if divvy_invite_preview_receipt(token) is not null then raise exception 'Issuer preview exposed invited-recipient-only data'; end if;
 perform set_config('test.uid',c::text,true);
 if divvy_invite_preview_receipt(token) is not null then raise exception 'Wrong recipient preview'; end if;
 begin perform divvy_redeem_invite_receipt(token,g);
  raise exception 'Wrong recipient accepted'; exception when insufficient_privilege then null; end;
 reset role; perform set_config('test.uid','',true);
 update auth.users set email_confirmed_at=null where id=b;
 set local role authenticated; perform set_config('test.uid',b::text,true);
 if divvy_invite_preview_receipt(token) is not null then raise exception 'Unconfirmed email previewed'; end if;
 begin perform divvy_redeem_invite_receipt(token,g);
   raise exception 'Unconfirmed email accepted'; exception when insufficient_privilege then null; end;
 reset role; perform set_config('test.uid','',true);
 update auth.users set email_confirmed_at=now() where id=b;
 update divvyinvites set expiresat=now()-interval '1 second' where id=token;
 set local role authenticated; perform set_config('test.uid',b::text,true);
 if divvy_invite_preview_receipt(token) is not null then raise exception 'Expired preview exposed'; end if;
 begin perform divvy_redeem_invite_receipt(token,g);
   raise exception 'Expired token accepted'; exception when insufficient_privilege then null; end;
 perform set_config('test.uid',a::text,true);
 token:=(divvy_issue_invite_receipt(g,'test2@example.invalid')->>'token')::uuid;
 perform set_config('test.uid',b::text,true);
 if divvy_invite_preview_receipt(old_token) is not null then raise exception 'Old token preview'; end if;
 if divvy_invite_preview_receipt(token) is distinct from jsonb_build_object('token',token,'userId',b,'divvyId',g,'name','Example') then
   raise exception 'Incorrect preview identity or group';
 end if;
 begin perform divvy_redeem_invite_receipt(token,other_group);
   raise exception 'Mismatched reviewed group accepted'; exception when sqlstate 'P1520' then null; end;
 if divvy_in_group(g) or divvy_invite_preview_receipt(token) is null then
   raise exception 'Mismatching review partially mutated the invitation/member';
 end if;
 result:=divvy_redeem_invite_receipt(token,g);
 if result is distinct from jsonb_build_object('token',token,'userId',b,'divvyId',g)
    or not divvy_in_group(g) or divvy_in_group(other_group) or divvy_invite_preview_receipt(token) is not null then
   raise exception 'Acceptance wrong group or token state';
 end if;
 begin perform divvy_redeem_invite_receipt(token,g);
   raise exception 'Consumed token accepted again'; exception when insufficient_privilege then null; end;
 begin perform divvy_issue_invite_receipt(g,'test3@example.invalid');
   raise exception 'Non-admin invited'; exception when insufficient_privilege then null; end;
 reset role; perform set_config('test.uid','',true);
 -- Historical self-paid/split expense and a temporary admin issuer.
 insert into expenses(divvyid,paidbyuserid,amount,category,description,date,currency)
 values(g,b,1.01,'other','history',current_date,'BRL') returning id into historical;
 insert into expensesplits values(historical,b,1.01);
 update divvy_members set role='admin' where divvy_id=g and user_id=b;
 set local role authenticated; perform set_config('test.uid',b::text,true);
 issuer_token:=(divvy_issue_invite_receipt(g,'test3@example.invalid')->>'token')::uuid;
 if divvy_leave_group(g)->>'departed'<>'true' then raise exception 'Settled historical departure failed'; end if;
 perform set_config('test.uid',c::text,true);
 if divvy_invite_preview_receipt(issuer_token) is not null then raise exception 'Former admin token preview'; end if;
 begin perform divvy_redeem_invite_receipt(issuer_token,g);
   raise exception 'Former admin token accepted'; exception when insufficient_privilege then null; end;
 perform set_config('test.uid',b::text,true);
 begin perform divvy_redeem_invite_receipt(token,g);
   raise exception 'Consumed invite rejoined after departure'; exception when insufficient_privilege then null; end;
 perform set_config('test.uid',a::text,true);
 -- Existing rule permits archived-group invitation; this migration must not
 -- implement a new policy for archived recurring projections.
 if not exists(select from divvy_close_group(g)) then raise exception 'Fixture archive failed'; end if;
 token:=(divvy_issue_invite_receipt(g,'test2@example.invalid')->>'token')::uuid;
 perform set_config('test.uid',b::text,true);
 if divvy_invite_preview_receipt(token) is null or divvy_redeem_invite_receipt(token,g)->>'divvyId'<>g::text then
   raise exception 'Archived invite behavior changed';
 end if;
 if not exists(select from divvy_member_history where divvy_id=g and user_id=b)
  or (select count(*) from expensesplits where expenseid=historical and participantuserid=b)<>1 then
  raise exception 'Rejoin lost/duplicated history';
 end if;
 reset role; perform set_config('test.uid','',true);
end $$;
