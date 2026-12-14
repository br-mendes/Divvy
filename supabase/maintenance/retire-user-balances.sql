-- Manual only. Run only for the approved live homologation release.
begin;
set local search_path = pg_catalog;
set local row_security = off;
set local lock_timeout = '3s';
set local statement_timeout = '15s';

do $retire$
declare
  target oid := to_regclass('public.user_balances');
begin
  if target is null then return; end if;
  if not exists (select 1 from pg_class where oid=target and relkind='r' and not relispartition) then
    raise exception 'Legacy object has unexpected type';
  end if;

  lock table public.user_balances in access exclusive mode;
  if to_regclass('public.user_balances') is distinct from target then
    raise exception 'Legacy table changed during lock acquisition';
  end if;
  if exists (select 1 from public.user_balances) then
    raise exception 'Legacy balance table contains data';
  end if;

  if not exists (select 1 from pg_class where oid=target and relowner='postgres'::regrole
      and relrowsecurity and not relforcerowsecurity and relpersistence='p'
      and relacl @> '{postgres=arwdDxtm/postgres,anon=arwdDxtm/postgres,authenticated=arwdDxtm/postgres,service_role=arwdDxtm/postgres}'::aclitem[]
      and cardinality(relacl)=4)
     or (select array_agg(concat_ws('|', a.attname, format_type(a.atttypid,a.atttypmod), a.attnotnull,
                  coalesce(pg_get_expr(d.adbin,d.adrelid),'')) order by a.attnum)
         from pg_attribute a left join pg_attrdef d on d.adrelid=a.attrelid and d.adnum=a.attnum
         where a.attrelid=target and a.attnum>0 and not a.attisdropped and a.attacl is null
     ) is distinct from array['id|uuid|t|gen_random_uuid()', 'user_id|uuid|f|', 'divvy_id|uuid|f|',
         'balance_amount|numeric(10,2)|f|0', 'last_calculated_at|timestamp with time zone|f|now()',
         'created_at|timestamp with time zone|f|now()']
     or (select array_agg(conname::text || '|' || pg_get_constraintdef(oid) order by conname)
         from pg_constraint where conrelid=target and contype<>'n'
     ) is distinct from array[
       'user_balances_divvy_id_fkey|FOREIGN KEY (divvy_id) REFERENCES public.divvies(id) ON DELETE CASCADE',
       'user_balances_pkey|PRIMARY KEY (id)',
       'user_balances_user_id_divvy_id_key|UNIQUE (user_id, divvy_id)',
       'user_balances_user_id_fkey|FOREIGN KEY (user_id) REFERENCES public.user_profiles(id) ON DELETE CASCADE']
     or (select array_agg(pg_get_indexdef(indexrelid) order by indexrelid::regclass::text)
         from pg_index where indrelid=target
     ) is distinct from array[
       'CREATE INDEX idx_user_balances_amount ON public.user_balances USING btree (balance_amount)',
       'CREATE INDEX idx_user_balances_user_divvy ON public.user_balances USING btree (user_id, divvy_id)',
       'CREATE UNIQUE INDEX user_balances_pkey ON public.user_balances USING btree (id)',
       'CREATE UNIQUE INDEX user_balances_user_id_divvy_id_key ON public.user_balances USING btree (user_id, divvy_id)']
     or exists (select 1 from pg_policy where polrelid=target) then
    raise exception 'Legacy balance schema changed; review the restoration script';
  end if;

  if exists (select 1 from pg_inherits where inhparent=target or inhrelid=target)
     or exists (select 1 from pg_trigger where tgrelid=target and not tgisinternal)
     or exists (select 1 from pg_publication_tables where schemaname='public' and tablename='user_balances')
     or exists (select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
                 where n.nspname not in ('pg_catalog','information_schema') and p.prosrc ~* '\muser_balances\M') then
    raise exception 'Legacy balance table still has consumers';
  end if;
  if to_regclass('cron.job') is not null then
    if exists (select 1 from cron.job where active and command ~* '\muser_balances\M') then
      raise exception 'Legacy balance table is referenced by an active job';
    end if;
  end if;

  -- Unanticipated dependencies also abort rather than being removed.
  drop table public.user_balances restrict;
end;
$retire$;
commit;
