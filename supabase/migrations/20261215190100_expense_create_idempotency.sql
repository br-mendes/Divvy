-- Additive. Install before deploying clients that send an Idempotency-Key.
begin;
set local lock_timeout = '5s';
create schema divvy_expense_private;
revoke all on schema divvy_expense_private from public, anon, authenticated;
grant usage on schema divvy_expense_private to authenticated;

create table divvy_expense_private.create_keys (
  group_id uuid not null references public.divvies(id) on delete cascade,
  actor_id uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null,
  request_hash bytea not null,
  primary key (group_id, actor_id, request_id)
);

-- Content is erased with the expense; the key survives as a tombstone
-- so a late retry cannot recreate a deliberately deleted expense.
create table divvy_expense_private.create_receipts (
  group_id uuid not null,
  actor_id uuid not null,
  request_id uuid not null,
  expense_id uuid not null references public.expenses(id) on delete cascade,
  receipt jsonb not null,
  primary key (group_id, actor_id, request_id),
  foreign key (group_id, actor_id, request_id)
    references divvy_expense_private.create_keys on delete cascade
);
create index divvy_expense_key_actor_idx on divvy_expense_private.create_keys(actor_id);
create unique index divvy_expense_receipt_expense_idx on divvy_expense_private.create_receipts(expense_id);
alter table divvy_expense_private.create_keys enable row level security;
alter table divvy_expense_private.create_receipts enable row level security;
revoke all on divvy_expense_private.create_keys, divvy_expense_private.create_receipts from public, anon, authenticated;
grant select, insert on divvy_expense_private.create_keys, divvy_expense_private.create_receipts to authenticated;

create policy own_group_expense_keys on divvy_expense_private.create_keys
  for all to authenticated using (
    actor_id = (select auth.uid()) and exists (
      select 1 from public.divvy_members m where m.divvy_id=group_id and m.user_id=(select auth.uid())
    )
  );

create policy own_group_expense_receipts on divvy_expense_private.create_receipts
  for all to authenticated using (
    actor_id = (select auth.uid()) and exists (
      select 1 from public.expenses e where e.id=expense_id and e.divvyid=group_id
    ) and exists (
      select 1 from public.divvy_members m where m.divvy_id=group_id and m.user_id=(select auth.uid())
    )
  );

create function public.divvy_create_expense_once(
  p_group uuid, p_request uuid, p_fields jsonb, p_splits jsonb
) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  actor uuid := auth.uid();
  payload_hash bytea;
  stored_hash bytea;
  result jsonb;
begin
  if actor is null or not exists (
    select 1 from public.divvy_members where divvy_id=p_group and user_id=actor
  ) then raise exception 'Membership required' using errcode='42501'; end if;

  if p_request is null or jsonb_typeof(p_fields) is distinct from 'object'
     or jsonb_typeof(p_splits) is distinct from 'array' then
    raise exception 'Invalid request' using errcode='22023';
  end if;

  -- Dictionary order in jsonb and list order in an already allocated split are immaterial.
  payload_hash := sha256(convert_to(jsonb_build_array(p_fields, (select
    coalesce(jsonb_agg(split order by split), '[]'::jsonb)
    from jsonb_array_elements(p_splits) as r(split)))::text, 'UTF8'));

  insert into divvy_expense_private.create_keys(group_id, actor_id, request_id, request_hash)
    values(p_group, actor, p_request, payload_hash)
    on conflict (group_id, actor_id, request_id) do nothing;
  if found then
    result := public.divvy_save_expense(p_group, null, p_fields, p_splits);
    insert into divvy_expense_private.create_receipts(group_id, actor_id, request_id, expense_id, receipt)
      values(p_group, actor, p_request, (result->>'id')::uuid, result);
    return result;
  end if;

  -- The unique key waits for a concurrent owner to commit or roll back. This
  -- second statement obtains a fresh snapshot under the default READ COMMITTED.
  select request_hash into stored_hash from divvy_expense_private.create_keys
    where group_id=p_group and actor_id=actor and request_id=p_request;
  if not found then
    raise exception 'Membership required' using errcode='42501';
  end if;
  if stored_hash is distinct from payload_hash then
    raise exception 'Idempotency key already used with different values' using errcode='P1471';
  end if;
  select receipt into result from divvy_expense_private.create_receipts
    where group_id=p_group and actor_id=actor and request_id=p_request;
  if not found then
    raise exception 'Previous expense is no longer available' using errcode='P1472';
  end if;
  return result;
end;
$$;

revoke all on function public.divvy_create_expense_once(uuid,uuid,jsonb,jsonb) from public, anon, authenticated;
grant execute on function public.divvy_create_expense_once(uuid,uuid,jsonb,jsonb) to authenticated;
commit;
