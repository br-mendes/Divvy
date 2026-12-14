-- Manual only. Run only after approval and checking the published version.
begin;
set local search_path = pg_catalog;
set local row_security = off;
set local lock_timeout = '3s';
set local statement_timeout = '15s';
do $retire$
declare
  target oid := to_regclass('public.recurring_expenses');
  expense oid := to_regclass('public.expenses');
  old_col smallint;
  old_fk oid;
begin
  if expense is null or to_regclass('public.divvy_expense_schedules') is null then
    raise exception 'Active recurrence schema missing';
  end if;
  select attnum into old_col from pg_attribute where attrelid=expense and attname='recurring_expense_id' and not attisdropped;
  if target is null and old_col is null then return; end if;
  if target is null or old_col is null or
     (select count(*) from pg_class where oid in (expense,target) and relkind='r' and not relispartition)<>2 then
    raise exception 'Incomplete or unexpected legacy recurrence schema';
  end if;
  lock table public.expenses, public.recurring_expenses in access exclusive mode;
  if to_regclass('public.expenses') is distinct from expense or to_regclass('public.recurring_expenses') is distinct from target then
    raise exception 'Relations changed while acquiring locks';
  end if;
  if exists (select 1 from public.recurring_expenses) or exists (select 1 from public.expenses where recurring_expense_id is not null) then
    raise exception 'Legacy recurrence data exists';
  end if;
  select oid into old_fk from pg_constraint where conrelid=expense and confrelid=target
    and conname='expenses_recurring_expense_id_fkey' and contype='f' and conkey=array[old_col]
    and convalidated and pg_get_constraintdef(oid)='FOREIGN KEY (recurring_expense_id) REFERENCES public.recurring_expenses(id)';
  if old_fk is null or not exists (select 1 from pg_attribute where attrelid=expense and attnum=old_col
      and attname='recurring_expense_id' and not attisdropped and atttypid='uuid'::regtype
      and not attnotnull and not atthasdef and attacl is null and col_description(expense,old_col) is null)
     or exists (select 1 from pg_depend where refclassid='pg_class'::regclass and refobjid=expense
         and refobjsubid=old_col and not (classid='pg_constraint'::regclass and objid=old_fk))
  then
    raise exception 'Expense column has unexpected definition or dependencies';
  end if;
  if not exists (select 1 from pg_class where oid=target and relowner='postgres'::regrole
      and relrowsecurity and not relforcerowsecurity and relpersistence='p' and obj_description(oid,'pg_class') is null
      and relacl @> '{postgres=arwdDxtm/postgres,anon=arwdDxtm/postgres,authenticated=arwdDxtm/postgres,service_role=arwdDxtm/postgres}'::aclitem[]
      and cardinality(relacl)=4)
     or (select array_agg(concat_ws('|',a.attname,format_type(a.atttypid,a.atttypmod),a.attnotnull,coalesce(pg_get_expr(d.adbin,d.adrelid),''))
             order by a.attnum) from pg_attribute a left join pg_attrdef d on d.adrelid=a.attrelid and d.adnum=a.attnum
             where a.attrelid=target and a.attnum>0 and not a.attisdropped and a.attacl is null and col_description(target,a.attnum) is null)
       is distinct from array[
        'id|uuid|t|gen_random_uuid()','divvy_id|uuid|f|','paid_by_user_id|uuid|f|','amount|numeric(10,2)|t|',
        'currency|character varying(3)|f|''BRL''::character varying','category_id|uuid|f|','description|text|t|',
        'frequency|character varying(20)|t|','interval_value|integer|f|1','start_date|date|t|','end_date|date|f|',
        'is_active|boolean|f|true','last_generated_at|timestamp with time zone|f|','next_due_at|timestamp with time zone|f|',
        'created_at|timestamp with time zone|f|now()','updated_at|timestamp with time zone|f|now()']
     or (select array_agg(conname::text order by conname) from pg_constraint where conrelid=target and contype<>'n') is distinct from
       array['recurring_expenses_category_id_fkey','recurring_expenses_divvy_id_fkey','recurring_expenses_frequency_check',
             'recurring_expenses_paid_by_user_id_fkey','recurring_expenses_pkey']
     or (select array_agg(pg_get_indexdef(indexrelid) order by indexrelid::regclass::text) from pg_index where indrelid=target) is distinct from
       array['CREATE INDEX idx_recurring_expenses_divvy_id ON public.recurring_expenses USING btree (divvy_id)',
             'CREATE INDEX idx_recurring_expenses_next_due ON public.recurring_expenses USING btree (next_due_at) WHERE (is_active = true)',
             'CREATE INDEX idx_recurring_expenses_paid_by ON public.recurring_expenses USING btree (paid_by_user_id)',
             'CREATE UNIQUE INDEX recurring_expenses_pkey ON public.recurring_expenses USING btree (id)']
     or exists (select 1 from pg_policy where polrelid=target)
  then
    raise exception 'Legacy recurrence definition changed';
  end if;
  if exists (select 1 from pg_inherits where inhparent in (expense,target) or inhrelid in (expense,target))
     or exists (select 1 from pg_trigger where tgrelid=target and not tgisinternal)
     or exists (select 1 from pg_publication_tables where schemaname='public' and tablename='recurring_expenses')
     or exists (select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
                  where n.nspname not in ('pg_catalog','information_schema') and p.prosrc ~* '\m(recurring_expense_id|recurring_expenses)\M')
  then
    raise exception 'Legacy recurrence still has consumers';
  end if;
  if to_regclass('cron.job') is not null then
    if exists (select 1 from cron.job where active and command ~* '\m(recurring_expense_id|recurring_expenses)\M') then
      raise exception 'Legacy recurrence has an active job';
    end if;
  end if;
  alter table public.expenses drop column recurring_expense_id restrict;
  drop table public.recurring_expenses restrict;
end;
$retire$;
commit;
