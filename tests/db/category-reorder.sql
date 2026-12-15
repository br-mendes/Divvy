\set ON_ERROR_STOP on
begin;
do $$ begin
  if has_function_privilege('anon','public.divvy_swap_category_order(uuid,uuid,uuid,integer,integer)','execute')
     or has_function_privilege('service_role','public.divvy_swap_category_order(uuid,uuid,uuid,integer,integer)','execute')
     or (select prosecdef from pg_proc where oid='public.divvy_swap_category_order(uuid,uuid,uuid,integer,integer)'::regprocedure) then
    raise exception 'Unexpected reorder privilege';
  end if;
end $$;
set local role authenticated;
select set_config('divvy.fixture_category_group','00000000-0000-0000-0000-000000000001',true);
do $$
declare g uuid:='00000000-0000-0000-0000-000000000001';
  a uuid:='00000000-0000-0000-0000-000000000011';
  b uuid:='00000000-0000-0000-0000-000000000012';
  c uuid:='00000000-0000-0000-0000-000000000013';
  n uuid:='00000000-0000-0000-0000-000000000015';
  z uuid:='00000000-0000-0000-0000-000000000016';
begin
  begin
    perform public.divvy_swap_category_order(g,n,a,null,10);
    raise exception 'null expected position accepted';
  exception when invalid_parameter_value then null; end;
  begin
    perform public.divvy_swap_category_order(g,z,a,0,10);
    raise exception 'ambiguous swap next to null accepted';
  exception when serialization_failure then null; end;
  if (select sortorder from public.expense_categories where id=n) is not null
     or (select sortorder from public.expense_categories where id=z) is distinct from 0 then
    raise exception 'invalid reorder changed categories';
  end if;
  begin
    perform public.divvy_swap_category_order(g,a,c,10,30);
    raise exception 'non-adjacent swap accepted';
  exception when serialization_failure then null; end;
  perform set_config('divvy.fixture_block_10','yes',true);
  begin
    perform public.divvy_swap_category_order(g,a,b,10,20);
    raise exception 'partly unauthorized swap accepted';
  exception when insufficient_privilege then null; end;
  if (select sortorder from public.expense_categories where id=a)<>10
     or (select sortorder from public.expense_categories where id=b)<>20 then raise exception 'partial update'; end if;

  perform set_config('divvy.fixture_block_10','no',true);
  perform public.divvy_swap_category_order(g,a,b,10,20);
  if (select sortorder from public.expense_categories where id=a)<>20
     or (select sortorder from public.expense_categories where id=b)<>10 then raise exception 'swap not persisted'; end if;
  begin
    perform public.divvy_swap_category_order(g,a,b,10,20);
    raise exception 'stale swap accepted';
  exception when serialization_failure then null; end;
  begin
    perform public.divvy_swap_category_order(g,a,b,20,20);
    raise exception 'tie accepted';
  exception when serialization_failure then null; end;
  begin
    perform public.divvy_swap_category_order(g,a,'00000000-0000-0000-0000-000000000021',20,10);
    raise exception 'cross-group swap accepted';
  exception when insufficient_privilege then null; end;
end;
$$;
rollback;
