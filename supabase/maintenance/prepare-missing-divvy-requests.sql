-- Targeted prerequisite for a verified absent public.divvy_requests.
-- Never run the full 20260129_000005_groups_extras migration for this gap.
-- Run only in an approved, quiesced release window; no records are created.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';
set local search_path = pg_catalog,public;
do $$
begin
  if to_regclass('public.divvy_requests') is not null
    or to_regclass('public.requests') is not null then
    raise exception 'Relação de solicitações já existe; revisar sem substituir';
  end if;
  if to_regclass('public.divvies') is null
    or to_regclass('public.divvy_members') is null
    or to_regprocedure('public.divvy_in_group(uuid)') is null then
    raise exception 'Estrutura canônica de grupos ausente';
  end if;
end
$$;
create table public.divvy_requests (
  id uuid primary key default pg_catalog.gen_random_uuid(),
  divvyid uuid not null,
  type text not null,
  status text not null default 'pending',
  requested_by uuid not null,
  target_userid uuid not null,
  reason text,
  note text,
  decided_by uuid,
  decidedat timestamptz,
  createdat timestamptz not null default pg_catalog.now(),
  updatedat timestamptz not null default pg_catalog.now()
);
alter table public.divvy_requests enable row level security;
revoke all on table public.divvy_requests from public,anon,authenticated,service_role;
grant select,insert,update on table public.divvy_requests to authenticated;
-- No permissive policies: the old application cannot activate this feature.
commit;
