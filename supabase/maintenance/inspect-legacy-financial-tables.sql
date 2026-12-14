-- Inspection only. Run with permission to see every row; never run as anon.
begin read only;
set local lock_timeout = '2s';
set local statement_timeout = '10s';
set local row_security = off;

-- query_to_xml quotes the scalar result of a read-only query. It is only
-- evaluated for existing ordinary tables and the names come from this list.
with candidates(name) as (
  values ('audit_logs'), ('divvymembers'), ('payment_method_audit_log'),
         ('recurring_expenses'), ('settlement_proposals'), ('settlement_transactions'),
         ('transactions'), ('user_balances'), ('user_profiles')
), relations as (
  select name, to_regclass(format('public.%I', name)) as relation
  from candidates
)
select r.name, c.relkind as object_kind,
  case when c.relkind = 'r' then
    ((xpath('/table/row/has_rows/text()', query_to_xml(
      format('select exists (select 1 from public.%I) as has_rows', r.name),
      false, false, ''
    )))[1]::text)::boolean
  end as has_rows,
  array(select format('%s.%I', k.conrelid::regclass, k.conname)
        from pg_constraint k where k.contype = 'f' and k.confrelid = c.oid
        and k.conrelid <> c.oid order by 1) as incoming_foreign_keys,
  (select count(*) from pg_depend d join pg_rewrite rw on rw.oid=d.objid
   where d.classid='pg_rewrite'::regclass and d.refclassid='pg_class'::regclass
     and d.refobjid=c.oid) as view_dependencies,
  (select count(*) from pg_trigger t where t.tgrelid=c.oid and not t.tgisinternal) as user_triggers,
  (select count(*) from pg_publication_tables pt
   where pt.schemaname='public' and pt.tablename=r.name) as publications,
  (select count(*) from pg_proc p join pg_namespace ns on ns.oid=p.pronamespace
   where ns.nspname not in ('pg_catalog','information_schema')
     and p.prosrc ~* ('\m'||r.name||'\M')) as routine_mentions,
  c.relrowsecurity as rls_enabled
from relations r left join pg_class c on c.oid=r.relation
order by r.name;
commit;
