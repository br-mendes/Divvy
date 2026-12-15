-- Manual least-privilege change for the reviewed legacy functions.
begin;
set local search_path = pg_catalog;
set local lock_timeout = '3s';
set local statement_timeout = '15s';

do $restrict$
declare
  target regprocedure;
begin
  foreach target in array array[
    to_regprocedure('public.delete_payment_method(uuid)'),
    to_regprocedure('public.toggle_payment_method_visibility(uuid,boolean)')
  ] loop
    if target is null or not exists (select 1 from pg_proc where oid=target and prosecdef) then
      raise exception 'Expected legacy payment function is missing or changed';
    end if;
    if not has_function_privilege('authenticated',target,'EXECUTE')
       or not has_function_privilege('service_role',target,'EXECUTE') then
      raise exception 'Expected authenticated and service grants are missing';
    end if;
  end loop;

  revoke execute on function public.delete_payment_method(uuid) from public, anon;
  revoke execute on function public.toggle_payment_method_visibility(uuid,boolean) from public, anon;

  foreach target in array array[
    'public.delete_payment_method(uuid)'::regprocedure,
    'public.toggle_payment_method_visibility(uuid,boolean)'::regprocedure
  ] loop
    if has_function_privilege('anon',target,'EXECUTE')
       or not has_function_privilege('authenticated',target,'EXECUTE')
       or not has_function_privilege('service_role',target,'EXECUTE') then
      raise exception 'Legacy payment function permissions did not reach the reviewed state';
    end if;
  end loop;
end;
$restrict$;
commit;
