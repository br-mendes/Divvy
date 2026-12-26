-- Also applied after seven migrations, before intentional activation.
begin;
set local role authenticated;
select set_config('test.uid','00000000-0000-0000-0000-000000000002',true);
do $$
begin
  begin
    insert into public.divvy_requests(divvyid,type,requested_by,target_userid)
    values('00000000-0000-0000-0000-000000000010','remove_member',
      '00000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000003');
    raise exception 'Prepared table prematurely allowed write';
  exception when insufficient_privilege then null; end;
end
$$;
rollback;
