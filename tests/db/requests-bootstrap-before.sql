-- No application records are created by the prerequisite itself.
insert into divvy_members(divvy_id,user_id,role) values
 ('00000000-0000-0000-0000-000000000010','00000000-0000-0000-0000-000000000002','member'),
 ('00000000-0000-0000-0000-000000000010','00000000-0000-0000-0000-000000000003','member');
begin;
do $$
begin
  if exists(select from public.divvy_requests)
    or exists(select from pg_policy where polrelid='public.divvy_requests'::regclass)
    or has_table_privilege('authenticated','public.divvy_requests','DELETE,TRUNCATE')
    or has_table_privilege('anon','public.divvy_requests','SELECT,INSERT,UPDATE,DELETE,TRUNCATE')
    or has_table_privilege('service_role','public.divvy_requests','SELECT,INSERT,UPDATE,DELETE,TRUNCATE')
  then raise exception 'Unexpected prepared table data, policies, or grants'; end if;
  insert into public.divvy_requests(divvyid,type,requested_by,target_userid)
    values('00000000-0000-0000-0000-000000000010','remove_member',
           '00000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000003');
  set local role authenticated;
  perform set_config('test.uid','00000000-0000-0000-0000-000000000002',true);
  begin
    insert into public.divvy_requests(divvyid,type,requested_by,target_userid)
    values('00000000-0000-0000-0000-000000000010','remove_member',
           '00000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000003');
    raise exception 'Prepared table allowed old write';
  exception when insufficient_privilege then null; end;
  if exists(select from public.divvy_requests) then raise exception 'Prepared table leaked'; end if;
end
$$;
rollback;
