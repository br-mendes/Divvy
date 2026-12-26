-- Dedicated disposable fixture; no production schema or credentials.
\ir member-departure-fixture.sql
alter table public.divvy_requests add column reason text,
 add column note text, add column decided_by uuid, add column decidedat timestamptz,
 add column createdat timestamptz not null default now(),
 add column updatedat timestamptz not null default now();
alter table public.divvy_requests enable row level security;
grant select,insert,update,delete on public.divvy_requests to authenticated;
-- The baseline extras allow only administrator SELECT, any member INSERT.
create policy fixture_old_admin_select on public.divvy_requests for select to authenticated
 using(exists(select 1 from public.divvy_members m where m.divvy_id=divvyid
   and m.user_id=auth.uid() and m.role in ('owner','admin')));
create policy fixture_old_member_insert on public.divvy_requests for insert to authenticated
 with check(public.divvy_in_group(divvyid));
create policy fixture_old_admin_update on public.divvy_requests for update to authenticated
 using(exists(select 1 from public.divvy_members m where m.divvy_id=divvyid
   and m.user_id=auth.uid() and m.role in ('owner','admin')))
 with check(exists(select 1 from public.divvy_members m where m.divvy_id=divvyid
   and m.user_id=auth.uid() and m.role in ('owner','admin')));
-- Additional synthetic legacy delete policy: the new SELECT receipt must
-- not widen any direct DELETE path.
create policy fixture_broad_old_delete on public.divvy_requests for delete to authenticated using(true);
insert into divvy_members values
 ('00000000-0000-0000-0000-000000000010','00000000-0000-0000-0000-000000000002','member'),
 ('00000000-0000-0000-0000-000000000010','00000000-0000-0000-0000-000000000003','member');
-- Same-tuple historical rows are deliberately not deleted, adopted or exposed.
insert into divvy_requests(divvyid,type,requested_by,target_userid)
 select '00000000-0000-0000-0000-000000000010','remove_member','00000000-0000-0000-0000-000000000002',
   '00000000-0000-0000-0000-000000000003' from generate_series(1,2);
\ir ../../supabase/migrations/20261225023000_member_departure_history.sql

do $$
declare g constant uuid:='00000000-0000-0000-0000-000000000010';
 b constant uuid:='00000000-0000-0000-0000-000000000002';
 c constant uuid:='00000000-0000-0000-0000-000000000003';
 result uuid;
begin
 set local role authenticated;
 perform set_config('test.uid',b::text,true);
 begin
   insert into divvy_requests(divvyid,type,requested_by,target_userid)
     values(g,'remove_member',b,c) returning id into strict result;
   raise exception 'Old policy unexpectedly issued a receipt';
 exception when insufficient_privilege then null; end;
end $$;

\ir ../../supabase/migrations/20261225030000_membership_receipts.sql

do $$
declare g constant uuid:='00000000-0000-0000-0000-000000000010';
 other_group constant uuid:='00000000-0000-0000-0000-000000000020';
 a constant uuid:='00000000-0000-0000-0000-000000000001';
 b constant uuid:='00000000-0000-0000-0000-000000000002';
 c constant uuid:='00000000-0000-0000-0000-000000000003';
 d constant uuid:='00000000-0000-0000-0000-000000000004';
 receipt public.divvy_requests%rowtype; current_receipt uuid; affected integer; exit_receipt jsonb;
begin
 if has_function_privilege('anon','public.is_divvy_member(uuid,uuid)','EXECUTE')
   or has_function_privilege('anon','public.is_divvy_admin_or_creator(uuid,uuid)','EXECUTE')
   or has_function_privilege('authenticated','divvy_departure_private.verify_removal_receipt()','EXECUTE')
 then raise exception 'Unsafe helper grants'; end if;
 if (select count(*) from divvy_requests)<>2 or exists(select from divvy_requests where receipt_verified)
 then raise exception 'Legacy receipt unexpectedly adopted or removed'; end if;
 -- Privileged maintenance without session cannot create own-provenance.
 insert into divvy_requests(divvyid,type,requested_by,target_userid,receipt_verified)
 values(g,'remove_member',b,c,true) returning * into receipt;
 if receipt.receipt_verified then raise exception 'Callerless insert forged marker'; end if;
 -- Deliberately stale mirror membership: canonical helper must reject it.
 insert into divvymembers(divvyid,userid,email,role) values(other_group,b,'test2@example.invalid','admin');
 set local role authenticated;
 perform set_config('test.uid',b::text,true);
 if not is_divvy_member(g) or is_divvy_member(g,c) or is_divvy_member(other_group)
    or is_divvy_admin_or_creator(other_group) or is_divvy_admin_or_creator(g,a)
    or is_divvy_admin_or_creator(g) or exists(select from divvy_requests)
 then raise exception 'Member oracle or legacy receipt visibility leak'; end if;
 begin insert into divvy_requests(divvyid,type,requested_by,target_userid)
 values(g,'remove_member',c,a); raise exception 'Forged actor accepted';
 exception when insufficient_privilege then null; end;
 begin insert into divvy_requests(divvyid,type,requested_by,target_userid)
 values(g,'remove_member',b,b); raise exception 'Self removal receipt accepted';
 exception when insufficient_privilege then null; end;
 begin insert into divvy_requests(divvyid,type,requested_by,target_userid)
 values(g,'remove_member',b,d); raise exception 'Nonmember target accepted';
 exception when insufficient_privilege then null; end;
 begin insert into divvy_requests(divvyid,type,status,requested_by,target_userid)
 values(g,'remove_member','approved',b,c); raise exception 'Forged final status accepted';
 exception when insufficient_privilege then null; end;
 begin insert into divvy_requests(divvyid,type,requested_by,target_userid,decided_by)
 values(g,'remove_member',b,c,a); raise exception 'Forged decision accepted';
 exception when insufficient_privilege then null; end;
 insert into divvy_requests(divvyid,type,requested_by,target_userid,reason,receipt_verified)
 values(g,'remove_member',b,c,'Legitimate',false) returning * into receipt;
 current_receipt:=receipt.id;
 if receipt.receipt_verified is distinct from true or receipt.requested_by<>b or receipt.target_userid<>c
    or receipt.status<>'pending' or (select count(*) from divvy_requests)<>1
 then raise exception 'Own verified RETURNING failed'; end if;
 begin insert into divvy_requests(divvyid,type,requested_by,target_userid)
 values(g,'remove_member',b,c); raise exception 'Duplicate verified tuple accepted';
 exception when unique_violation then null; end;
 update divvy_requests set status='rejected',decided_by=b,decidedat=now() where id=current_receipt;
 get diagnostics affected=row_count;
 if affected<>0 then raise exception 'Member rejected own request'; end if;
 delete from divvy_requests where id=current_receipt;
 get diagnostics affected=row_count;
 if affected<>0 then raise exception 'New SELECT accidentally enabled old DELETE'; end if;
 perform set_config('test.uid',c::text,true);
 if exists(select from divvy_requests) or is_divvy_member(g,b)
 then raise exception 'Other member saw receipt'; end if;
 perform set_config('test.uid',d::text,true);
 if exists(select from divvy_requests) or is_divvy_member(g,b) or is_divvy_admin_or_creator(g,a)
 then raise exception 'Outsider oracle'; end if;
 perform set_config('test.uid',a::text,true);
 if not is_divvy_admin_or_creator(g) or not is_divvy_member(g,a) or is_divvy_member(g,b)
   or (select count(*) from divvy_requests where divvyid=g)<>4
 then raise exception 'Admin lost receipts or oracle exposed foreign identity'; end if;
 begin update divvy_requests set receipt_verified=true where not receipt_verified;
 raise exception 'Legacy upgrade accepted'; exception when insufficient_privilege then null; end;
 begin update divvy_requests set status='approved',decided_by=a,decidedat=now() where id=current_receipt;
 raise exception 'Direct approval accepted'; exception when insufficient_privilege then null; end;
 update divvy_requests set status='rejected',decided_by=a,decidedat=now()
  where divvyid=g and id=current_receipt and type='remove_member' and status='pending' returning * into receipt;
 if receipt.id<>current_receipt or receipt.status<>'rejected' or not receipt.receipt_verified then
  raise exception 'Admin rejection receipt not preserved'; end if;
 update divvy_requests set status='rejected',decided_by=a,decidedat=now()
  where divvyid=g and id=current_receipt and type='remove_member' and status='pending';
 get diagnostics affected=row_count;
 if affected<>0 then raise exception 'Repeat changed request'; end if;
 perform set_config('test.uid',b::text,true);
 if exists(select from divvy_requests) then raise exception 'Completed private receipt visible to member'; end if;
 -- Rejection releases the verified pending tuple; no history is deleted.
 insert into divvy_requests(divvyid,type,requested_by,target_userid)
 values(g,'remove_member',b,c) returning * into receipt;
 if receipt.id=current_receipt or not receipt.receipt_verified then raise exception 'New receipt failed after rejection'; end if;
 begin perform divvy_leave_group(g); raise exception 'Pending request did not block departure';
 exception when sqlstate 'P1511' then null; end;
 perform set_config('test.uid',a::text,true);
 update divvy_requests set status='rejected',decided_by=a,decidedat=now()
   where divvyid=g and status='pending';
 perform set_config('test.uid',b::text,true);
 exit_receipt:=divvy_leave_group(g);
 if exit_receipt->>'departed'<>'true' then raise exception 'Departure receipt not confirmed'; end if;
 if is_divvy_member(g) or exists(select from divvy_requests) then raise exception 'Departure retained access'; end if;
 perform set_config('test.uid',a::text,true);
 if (select count(*) from divvy_requests where divvyid=g)<>5 then raise exception 'Admin lost departing member history'; end if;
 reset role;
 perform set_config('test.uid','',true);
 if (select count(*) from divvy_requests where not receipt_verified)<>3
   or (select count(*) from divvy_requests where receipt_verified)<>2
 then raise exception 'Legacy or verified records lost'; end if;
end $$;
