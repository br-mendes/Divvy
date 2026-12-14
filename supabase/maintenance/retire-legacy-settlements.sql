-- Manual only. This is not part of the migration chain.
begin;
set local search_path = pg_catalog;
set local row_security = off;
set local lock_timeout = '3s';
set local statement_timeout = '15s';

do $retire$
declare
  proposals oid := to_regclass('public.settlement_proposals');
  transactions oid := to_regclass('public.settlement_transactions');
  target oid;
  expected_columns text[];
begin
  if proposals is null and transactions is null then return; end if;
  if proposals is null or transactions is null then
    raise exception 'Legacy tables must be retired as a pair';
  end if;
  if (select count(*) from pg_class where oid in (proposals,transactions) and relkind='r' and not relispartition) <> 2 then
    raise exception 'Legacy object has unexpected type';
  end if;
  lock table public.settlement_proposals, public.settlement_transactions in access exclusive mode;
  if to_regclass('public.settlement_proposals') is distinct from proposals
     or to_regclass('public.settlement_transactions') is distinct from transactions then
    raise exception 'Legacy table changed during lock acquisition';
  end if;
  if exists (select 1 from public.settlement_proposals)
     or exists (select 1 from public.settlement_transactions) then
    raise exception 'Legacy table contains data';
  end if;

  foreach target in array array[proposals, transactions] loop
    expected_columns := case when target=proposals then
      array['id', 'divvy_id', 'created_by', 'title', 'description', 'optimization_algorithm', 'total_amount', 'transaction_count', 'proposed_at', 'expires_at', 'status', 'accepted_by', 'accepted_at', 'created_at']
    else array['id', 'proposal_id', 'from_user_id', 'to_user_id', 'amount', 'payment_method_id', 'due_date', 'status', 'confirmed_at', 'confirmed_by', 'notes', 'created_at'] end;
    if (select array_agg(attname::text order by attnum) from pg_attribute
         where attrelid=target and attnum>0 and not attisdropped) is distinct from expected_columns
       or not exists (select 1 from pg_class where oid=target and relrowsecurity and not relforcerowsecurity)
       or exists (select 1 from pg_policy where polrelid=target) then
      raise exception 'Legacy schema changed; review the restoration script';
    end if;
  end loop;

  if exists (select 1 from pg_inherits where inhparent in (proposals,transactions) or inhrelid in (proposals,transactions))
     or exists (select 1 from pg_trigger where tgrelid in (proposals,transactions) and not tgisinternal)
     or exists (select 1 from pg_publication_tables where schemaname='public' and tablename in ('settlement_proposals','settlement_transactions'))
     or exists (select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
                 where n.nspname not in ('pg_catalog','information_schema')
                 and p.prosrc ~* '\m(settlement_proposals|settlement_transactions)\M') then
    raise exception 'Legacy tables still have consumers';
  end if;
  -- Drop the referencing table first. RESTRICT and this transaction ensure
  -- any unexpected dependency aborts the entire operation, not half the pair.
  drop table public.settlement_transactions restrict;
  drop table public.settlement_proposals restrict;
end;
$retire$;
commit;
