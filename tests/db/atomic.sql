set role authenticated;
do $$
declare
  g uuid := '00000000-0000-0000-0000-000000000010';
  a uuid := '00000000-0000-0000-0000-000000000001';
  b uuid := '00000000-0000-0000-0000-000000000002';
  outsider uuid := '00000000-0000-0000-0000-000000000003';
  eid uuid;
  fields jsonb := '{"cents":1000,"date":"2026-01-10","category":"food","description":"original"}';
  valid jsonb := jsonb_build_array(jsonb_build_object('userid',a,'amount_cents',1000));
  bad jsonb;
begin
  perform set_config('test.uid',a::text,true);
  eid := (public.divvy_save_expense(g,null,fields,valid)->>'id')::uuid;
  begin
    perform public.divvy_save_expense(g,eid,'{"cents":666,"description":"changed"}',
      jsonb_build_array(jsonb_build_object('userid',b,'amount_cents',666)));
    raise exception 'The injected failure did not occur';
  exception when check_violation then null; end;
  if not exists (select from expenses where id=eid and amount=10 and description='original')
    or not exists (select from expensesplits where expenseid=eid and participantuserid=a and amountowed=10)
    then raise exception 'Failed rollback'; end if;
  foreach bad in array array[
    jsonb_build_array(jsonb_build_object('userid',outsider,'amount_cents',1000)),
    jsonb_build_array(jsonb_build_object('userid',a,'amount_cents',999)),
    jsonb_build_array(jsonb_build_object('userid',a,'amount_cents',500),jsonb_build_object('userid',a,'amount_cents',500)),
    jsonb_build_array(jsonb_build_object('userid',a,'amount_cents',500.5),jsonb_build_object('userid',b,'amount_cents',499.5))
  ] loop
    begin
      perform public.divvy_save_expense(g,eid,'{}',bad);
      raise exception 'Accepted invalid allocation';
    exception when invalid_parameter_value then null; end;
  end loop;
  begin
    perform public.divvy_save_expense(g,eid,'{"date":"2025-01-31"}',valid);
    raise exception 'Closed period accepted' using errcode='XX000';
  exception when sqlstate 'P0001' then null; end;
  update expenses set locked=true where id=eid;
  begin
    perform public.divvy_save_expense(g,eid,'{}',valid);
    raise exception 'Locked expense accepted' using errcode='XX000';
  exception when sqlstate 'P0001' then null; end;
  update expenses set locked=false where id=eid;
  perform public.divvy_save_expense(g,eid,'{}',jsonb_build_array(
    jsonb_build_object('userid',a,'amount_cents',333),jsonb_build_object('userid',b,'amount_cents',667)));
  if (select sum(amountowed) from expensesplits where expenseid=eid) is distinct from 10::numeric
    or (select count(*) from expensesplits where expenseid=eid)<>2 then raise exception 'Wrong sum'; end if;
  perform set_config('test.uid',outsider::text,true);
  if exists(select from expenses) or exists(select from expensesplits) then raise exception 'Cross-group visibility'; end if;
  begin
    perform public.divvy_save_expense(g,eid,'{}',valid);
    raise exception 'Accepted outsider';
  exception when insufficient_privilege then null; end;
  if has_function_privilege('anon','public.divvy_save_expense(uuid,uuid,jsonb,jsonb)','EXECUTE')
    then raise exception 'Unexpected anonymous access'; end if;
end $$;
reset role;
