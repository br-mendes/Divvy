-- Read-only. Returns metadata only; never reads payment methods or files.
begin read only;

select t.nspname as schema_name, c.relname as relation_name,
       c.relrowsecurity as rls_enabled, c.relforcerowsecurity as force_rls,
       has_table_privilege('authenticated', c.oid, 'select') as authenticated_can_select,
       has_table_privilege('authenticated', c.oid, 'insert') as authenticated_can_insert,
       has_table_privilege('authenticated', c.oid, 'update') as authenticated_can_update,
       has_table_privilege('authenticated', c.oid, 'delete') as authenticated_can_delete
from pg_catalog.pg_class c
join pg_catalog.pg_namespace t on t.oid = c.relnamespace
where (t.nspname = 'public' and c.relname in ('payment_methods','expense_attachments','expenses','divvies','divvy_members','divvy_periods'))
   or (t.nspname = 'storage' and c.relname = 'objects')
order by 1,2;

select schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
from pg_catalog.pg_policies
where (schemaname = 'public' and tablename in ('payment_methods','expense_attachments','divvy_periods'))
   or (schemaname = 'storage' and tablename = 'objects')
order by 1,2,3;

select indexname, indexdef from pg_catalog.pg_indexes
where schemaname='public' and tablename='divvy_periods'
order by 1;

select routine_name, grantee, privilege_type from information_schema.routine_privileges
where routine_schema='public' and routine_name in ('divvy_change_period','divvy_create_expense_once')
order by 1,2,3;

rollback;
