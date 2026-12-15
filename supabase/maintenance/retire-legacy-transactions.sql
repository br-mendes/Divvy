-- Manual only after the approved release; never drop the current settlement ledger.
begin;
set local search_path = pg_catalog;
set local row_security = off;
set local lock_timeout = '3s';
set local statement_timeout = '15s';
do $retire$
declare
  target oid := to_regclass('public.transactions');
begin
  if target is null then return; end if;
  if to_regclass('public.divvy_settlement_payments') is null or
     not exists(select 1 from pg_class where oid=target and relkind='r' and not relispartition)
  then raise exception 'Unexpected transaction relations'; end if;

  lock table public.transactions in access exclusive mode;
  if to_regclass('public.transactions') is distinct from target then
    raise exception 'Legacy transaction relation changed during lock';
  end if;
  if exists (select 1 from public.transactions) then
    raise exception 'Legacy transactions contains data';
  end if;
  if not exists (select 1 from pg_class where oid=target and relowner='postgres'::regrole
      and relrowsecurity and not relforcerowsecurity and relpersistence='p'
      and obj_description(oid,'pg_class') is null
      and relacl @> '{postgres=arwdDxtm/postgres,anon=arwdDxtm/postgres,authenticated=arwdDxtm/postgres,service_role=arwdDxtm/postgres}'::aclitem[]
      and cardinality(relacl)=4)
     or (select array_agg(concat_ws('|',a.attname,format_type(a.atttypid,a.atttypmod),a.attnotnull,coalesce(pg_get_expr(d.adbin,d.adrelid),''))
          order by a.attnum) from pg_attribute a left join pg_attrdef d on d.adrelid=a.attrelid and d.adnum=a.attnum
          where a.attrelid=target and a.attnum>0 and not a.attisdropped and a.attacl is null
            and col_description(target,a.attnum) is null)
        is distinct from array['id|uuid|t|gen_random_uuid()', 'divvyid|uuid|t|', 'fromuserid|uuid|t|', 'touserid|uuid|t|',
          'amount|numeric(10,2)|t|', 'status|text|f|''pending''::text', 'paidat|timestamp without time zone|f|',
          'createdat|timestamp without time zone|f|now()', 'updatedat|timestamp without time zone|f|now()']
     or (select array_agg(conname::text||'|'||pg_get_constraintdef(oid) order by conname)
         from pg_constraint where conrelid=target and contype<>'n') is distinct from array[
          'different_users|CHECK ((fromuserid <> touserid))',
          'transactions_amount_check|CHECK ((amount > (0)::numeric))',
          'transactions_divvyid_fkey|FOREIGN KEY (divvyid) REFERENCES public.divvies(id) ON DELETE CASCADE',
          'transactions_fromuserid_fkey|FOREIGN KEY (fromuserid) REFERENCES auth.users(id)',
          'transactions_pkey|PRIMARY KEY (id)',
          'transactions_status_check|CHECK ((status = ANY (ARRAY[''pending''::text, ''paymentsent''::text, ''confirmed''::text, ''rejected''::text])))',
          'transactions_touserid_fkey|FOREIGN KEY (touserid) REFERENCES auth.users(id)']
     or (select array_agg(pg_get_indexdef(indexrelid) order by indexrelid::regclass::text) from pg_index where indrelid=target)
          is distinct from array[
          'CREATE INDEX idx_transactions_divvyid ON public.transactions USING btree (divvyid)',
          'CREATE INDEX idx_transactions_fromuserid ON public.transactions USING btree (fromuserid)',
          'CREATE INDEX idx_transactions_status ON public.transactions USING btree (status)',
          'CREATE INDEX idx_transactions_touserid ON public.transactions USING btree (touserid)',
          'CREATE UNIQUE INDEX transactions_pkey ON public.transactions USING btree (id)']
     or (select array_agg(concat_ws('|',polname,polcmd,polpermissive,polroles::text,
                  pg_get_expr(polqual,polrelid),coalesce(pg_get_expr(polwithcheck,polrelid),'')) order by polname)
          from pg_policy where polrelid=target) is distinct from array[
          'Manage transactions|*|t|{0}|((fromuserid = auth.uid()) OR (touserid = auth.uid()))|',
          E'View transactions|r|t|{0}|(divvyid IN ( SELECT public.get_my_divvies() AS get_my_divvies))|']
  then raise exception 'Legacy transaction schema changed'; end if;
  if exists(select 1 from pg_inherits where inhparent=target or inhrelid=target)
     or exists(select 1 from pg_trigger where tgrelid=target and not tgisinternal)
     or exists(select 1 from pg_publication_tables where schemaname='public' and tablename='transactions')
     or exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
               where n.nspname not in ('pg_catalog','information_schema') and p.prosrc ~* '\mtransactions\M')
  then raise exception 'Legacy transaction table still has consumers'; end if;
  if to_regclass('cron.job') is not null then
    if exists (select 1 from cron.job where active and command ~* '\mtransactions\M') then
      raise exception 'Legacy transaction table still has an active job';
    end if;
  end if;
  drop table public.transactions restrict;
end;
$retire$;
commit;
