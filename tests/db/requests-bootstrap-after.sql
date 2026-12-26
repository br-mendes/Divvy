begin;
do $$
declare
  g constant uuid:='00000000-0000-0000-0000-000000000010';
  a constant uuid:='00000000-0000-0000-0000-000000000001';
  b constant uuid:='00000000-0000-0000-0000-000000000002';
  c constant uuid:='00000000-0000-0000-0000-000000000003';
  d constant uuid:='00000000-0000-0000-0000-000000000004';
  req uuid; n int;
begin
  if exists(select from public.divvy_requests)
    or (select count(*) from pg_policy where polrelid='public.divvy_requests'::regclass)<>9
    or has_table_privilege('authenticated','public.divvy_requests','DELETE,TRUNCATE')
    or has_table_privilege('anon','public.divvy_requests','SELECT,INSERT,UPDATE,DELETE,TRUNCATE')
    or has_table_privilege('service_role','public.divvy_requests','SELECT,INSERT,UPDATE,DELETE,TRUNCATE')
  then raise exception 'Requests unsafe ACL or unexpected initial state'; end if;
  set local role authenticated;
  perform set_config('test.uid',b::text,true);
  insert into public.divvy_requests(divvyid,type,requested_by,target_userid)
    values(g,'remove_member',b,c) returning id into strict req;
  if not exists(select from public.divvy_requests where id=req and receipt_verified and status='pending')
  then raise exception 'Own receipt not visible'; end if;
  begin insert into public.divvy_requests(divvyid,type,requested_by,target_userid) values(g,'remove_member',b,c);
    raise exception 'Duplicate accepted'; exception when unique_violation then null; end;
  begin insert into public.divvy_requests(divvyid,type,requested_by,target_userid) values(g,'remove_member',a,c);
    raise exception 'Forged actor accepted'; exception when insufficient_privilege then null; end;
  begin insert into public.divvy_requests(divvyid,type,requested_by,target_userid) values(g,'remove_member',b,d);
    raise exception 'Outsider target accepted'; exception when insufficient_privilege then null; end;
  begin insert into public.divvy_requests(divvyid,type,requested_by,target_userid) values(g,'remove_member',b,b);
    raise exception 'Self target accepted'; exception when insufficient_privilege then null; end;
  begin insert into public.divvy_requests(divvyid,type,status,requested_by,target_userid)
    values(g,'remove_member','approved',b,c); raise exception 'Forged decision accepted';
    exception when insufficient_privilege then null; end;
  begin perform public.divvy_leave_group(g); raise exception 'Pending request did not block departure';
    exception when sqlstate 'P1511' then null; end;
  update public.divvy_requests set status='rejected',decided_by=b,decidedat=now() where id=req;
  get diagnostics n=row_count; if n<>0 then raise exception 'Member decided own request'; end if;
  perform set_config('test.uid',c::text,true);
  if exists(select from public.divvy_requests where id=req) then raise exception 'Peer can read another member receipt'; end if;
  perform set_config('test.uid',d::text,true);
  if exists(select from public.divvy_requests where id=req) then raise exception 'Outsider read request'; end if;
  begin insert into public.divvy_requests(divvyid,type,requested_by,target_userid) values(g,'remove_member',d,c);
    raise exception 'Outsider created'; exception when insufficient_privilege then null; end;
  perform set_config('test.uid',a::text,true);
  if not exists(select from public.divvy_requests where id=req and receipt_verified) then raise exception 'Admin read denied'; end if;
  begin update public.divvy_requests set status='approved',decided_by=a,decidedat=now() where id=req;
    raise exception 'Approval accepted'; exception when insufficient_privilege then null; end;
  begin delete from public.divvy_requests where id=req; raise exception 'Direct DELETE accepted';
    exception when insufficient_privilege then null; end;
  begin execute 'truncate table public.divvy_requests'; raise exception 'Direct TRUNCATE accepted';
    exception when insufficient_privilege then null; end;
  update public.divvy_requests set status='rejected',decided_by=a,decidedat=now() where id=req;
  get diagnostics n=row_count;
  if n<>1 or not exists(select from public.divvy_requests where id=req and receipt_verified and status='rejected')
  then raise exception 'Admin rejection failed'; end if;
  perform set_config('test.uid',b::text,true);
  if exists(select from public.divvy_requests where id=req) then raise exception 'Rejected receipt visible to ordinary member'; end if;
  insert into public.divvy_requests(divvyid,type,requested_by,target_userid)
    values(g,'remove_member',b,c) returning id into strict req;
  if not exists(select from public.divvy_requests where id=req and receipt_verified and status='pending')
  then raise exception 'New receipt after rejection failed'; end if;
end
$$;
rollback;
