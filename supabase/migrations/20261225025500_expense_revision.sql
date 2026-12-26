-- A revision covers expense fields and all splits. Do not expose the internal
-- save helper schema in the Data API. Supported edits require an exact version.
begin;
set local lock_timeout = '5s';
alter table public.expenses add column revision bigint not null default 1 check (revision > 0);
create schema divvy_revision_private;
revoke all on schema divvy_revision_private from public, anon, authenticated;
grant usage on schema divvy_revision_private to authenticated;

-- Alphabetically after the departure/period guards: their lock-only check
-- sees the original row, so closing/reopening an old historical expense works.
create function divvy_revision_private.bump_expense() returns trigger
language plpgsql set search_path='' as $$
begin
  new.revision := case when tg_op='INSERT' then 1 else old.revision + 1 end;
  return new;
end $$;
revoke all on function divvy_revision_private.bump_expense() from public, anon, authenticated;
create trigger revision_expense before insert or update on public.expenses
for each row execute function divvy_revision_private.bump_expense();

-- The departure guard checks the actor, parent and financial references
-- first. A split writer that already holds a child row must not wait on an
-- expense row held by a concurrent edit. The expense update and its guards
-- are part of the same transaction and roll back with the split mutation.
create function divvy_revision_private.bump_split_parent() returns trigger
language plpgsql security definer set search_path='' as $$
declare eid uuid;
begin
  eid := case when tg_op='DELETE' then old.expenseid else new.expenseid end;
  if tg_op='UPDATE' and old.expenseid is distinct from new.expenseid then
    raise exception 'Expense identity is immutable' using errcode='42501';
  end if;
  perform 1 from public.expenses where id=eid for update nowait;
  if found then
    update public.expenses set revision=revision where id=eid;
  elsif tg_op<>'DELETE' or pg_trigger_depth()<=1 then
    raise exception 'Expense unavailable' using errcode='42501';
  end if;
  if tg_op='DELETE' then return old; end if;
  return new;
end $$;
revoke all on function divvy_revision_private.bump_split_parent() from public, anon, authenticated;
create trigger revision_split before insert or update or delete on public.expensesplits
for each row execute function divvy_revision_private.bump_split_parent();

-- Reuse the exact validated write implementation, still SECURITY INVOKER.
-- The pre-existing public signature is retained for creation and recurring
-- expenses only. The API must never fall back to a blind edit.
alter function public.divvy_save_expense(uuid,uuid,jsonb,jsonb) set schema divvy_revision_private;
create function public.divvy_save_expense(p_group uuid,p_expense uuid,p_fields jsonb,p_splits jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
begin
  if p_expense is not null then
    raise exception 'Expense revision required' using errcode='P1480';
  end if;
  return divvy_revision_private.divvy_save_expense(p_group,null,p_fields,p_splits);
end $$;

create function public.divvy_update_expense_revision(p_group uuid,p_expense uuid,
  p_revision text,p_fields jsonb,p_splits jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare previous public.expenses%rowtype; saved jsonb; current_revision bigint;
begin
  if auth.uid() is null or not exists (
    select 1 from public.divvy_members where divvy_id=p_group and user_id=auth.uid()
  ) then raise exception 'Membership required' using errcode='42501'; end if;
  if p_expense is null or p_revision is null or p_revision !~ '^[1-9][0-9]{0,18}$'
     or (length(p_revision)=19 and p_revision > '9223372036854775807') then
    raise exception 'Invalid revision' using errcode='22023';
  end if;
  select * into previous from public.expenses
    where id=p_expense and divvyid=p_group for update;
  if not found then raise exception 'Expense not found' using errcode='P0002'; end if;
  if previous.revision <> p_revision::bigint then
    raise exception 'Stale expense revision' using errcode='P1481';
  end if;
  if previous.locked is distinct from false then
    raise exception 'Locked or unknown' using errcode='P0001';
  end if;
  saved := divvy_revision_private.divvy_save_expense(p_group,p_expense,p_fields,p_splits);
  select revision into current_revision from public.expenses where id=p_expense and divvyid=p_group;
  if not found or current_revision <= previous.revision then
    raise exception 'Expense revision not updated' using errcode='42501';
  end if;
  return saved || jsonb_build_object('revision',current_revision::text);
end $$;

-- One SELECT with one statement snapshot. The bounded aggregation cannot
-- silently turn PostgREST row limits into a partial allocation.
create function public.divvy_read_expense_edit(p_group uuid,p_expense uuid)
returns jsonb language sql stable security invoker set search_path='' as $$
  select jsonb_build_object('expense',jsonb_build_object(
    'id',e.id,'divvyid',e.divvyid,'paidbyuserid',e.paidbyuserid,
    'amount',trim_scale(e.amount::numeric)::text,'category',e.category,'description',e.description,
    'date',e.date,'createdat',to_jsonb(e)->'createdat','locked',e.locked,
    'revision',e.revision::text
  ),'count',a.n,'splits',a.rows)
  from public.expenses e
  cross join lateral (
    select count(*) n,coalesce(jsonb_agg(jsonb_build_object(
      'userid',s.participantuserid,'amount',trim_scale(s.amountowed::numeric)::text
    ) order by s.participantuserid),'[]'::jsonb) rows
    from (select participantuserid,amountowed from public.expensesplits
          where expenseid=e.id order by participantuserid limit 1001) s
  ) a
  where e.id=p_expense and e.divvyid=p_group and exists (
    select 1 from public.divvy_members where divvy_id=p_group and user_id=auth.uid()
  )
$$;
revoke all on function divvy_revision_private.divvy_save_expense(uuid,uuid,jsonb,jsonb) from public, anon, authenticated;
grant execute on function divvy_revision_private.divvy_save_expense(uuid,uuid,jsonb,jsonb) to authenticated;
revoke all on function public.divvy_save_expense(uuid,uuid,jsonb,jsonb), public.divvy_read_expense_edit(uuid,uuid),
  public.divvy_update_expense_revision(uuid,uuid,text,jsonb,jsonb) from public, anon, authenticated;
grant execute on function public.divvy_save_expense(uuid,uuid,jsonb,jsonb), public.divvy_read_expense_edit(uuid,uuid),
  public.divvy_update_expense_revision(uuid,uuid,text,jsonb,jsonb) to authenticated;
commit;
