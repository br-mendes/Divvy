-- Manual, opt-in cleanup. Do not put this file in the automatic migration chain.
-- Run only after the schema restore rehearsal and review of external consumers.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '15s';
set local row_security = off;
do $retire$
declare
  target oid := to_regclass('public.broadcastmessages');
begin
  if target is null then
    return;
  end if;
  if not exists (select 1 from pg_class where oid = target and relkind = 'r' and not relispartition) then
    raise exception 'Obsolete object has unexpected type';
  end if;
  lock table public.broadcastmessages in access exclusive mode;
  if to_regclass('public.broadcastmessages') is distinct from target then
    raise exception 'Obsolete table changed during lock acquisition';
  end if;
  if exists (select 1 from public.broadcastmessages) then
    raise exception 'Obsolete table still contains data';
  end if;
  if exists (select 1 from pg_inherits where inhparent = target or inhrelid = target)
     or exists (select 1 from pg_trigger where tgrelid = target and not tgisinternal)
     or exists (select 1 from pg_publication_tables where schemaname = 'public' and tablename = 'broadcastmessages')
     or exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname not in ('pg_catalog','information_schema') and p.prosrc ~* '\mbroadcastmessages\M') then
    raise exception 'Obsolete table still has database consumers';
  end if;
  drop table public.broadcastmessages restrict;
end;
$retire$;
commit;
