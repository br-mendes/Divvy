-- Revalidate every canonical BRL expense when an open group is closed.
-- NOWAIT: fail closed instead of waiting while any validated table is being written.
begin;
create function public.divvy_validate_group_closure() returns trigger
language plpgsql volatile security definer set search_path='' set row_security=off as $$
begin
  if current_setting('transaction_isolation') <> 'read committed' then
    raise exception using errcode='55000',message='Closure requires a current snapshot';
  end if;
  lock table public.divvy_members,public.expenses,public.expensesplits in share mode nowait;
  if exists (
    select 1 from public.expenses e
    left join lateral (
      select count(*) as n,count(distinct s.participantuserid) as distinct_n,
             sum(s.amountowed::numeric) as total,
             bool_or(s.amountowed is null or s.amountowed::text in ('NaN','Infinity','-Infinity')
               or s.amountowed::numeric<0 or s.amountowed::numeric<>trunc(s.amountowed::numeric,2)
               or not exists(select 1 from public.divvy_members m where m.divvy_id=new.id and m.user_id=s.participantuserid)) as invalid
      from public.expensesplits s where s.expenseid=e.id
    ) split on true
    where e.divvyid=new.id and (
      e.currency is distinct from 'BRL' or e.amount is null or e.amount::text in ('NaN','Infinity','-Infinity')
      or e.amount::numeric<=0 or e.amount::numeric<>trunc(e.amount::numeric,2) or e.amount::numeric*100>9007199254740991
      or not exists(select 1 from public.divvy_members m where m.divvy_id=new.id and m.user_id=e.paidbyuserid)
      or split.n=0 or split.n<>split.distinct_n or split.invalid is true or split.total is distinct from e.amount::numeric
    )
  ) then
    raise exception using errcode='PDC01',message='Inconsistent group expenses or splits';
  end if;
  return new;
end;
$$;
revoke all on function public.divvy_validate_group_closure() from public, anon, authenticated, service_role;
create trigger divvy_validate_group_closure before update of isarchived on public.divvies
for each row when (new.isarchived is true and old.isarchived is distinct from true)
execute function public.divvy_validate_group_closure();
-- Keep the API fail-closed if this migration has not been installed.
create function public.divvy_close_group(p_group uuid)
returns table(id uuid,isarchived boolean)
language plpgsql security invoker set search_path='' as $$
begin
  if auth.uid() is null or not exists (
    select 1 from public.divvy_members m
    join public.divvies g on g.id=m.divvy_id and g.creatorid=m.user_id
    where m.divvy_id=p_group and m.user_id=auth.uid() and m.role in ('owner','admin')
  ) then raise exception using errcode='42501',message='Group owner required'; end if;
  return query update public.divvies g set isarchived=true,endedat=statement_timestamp() at time zone 'UTC'
    where g.id=p_group and g.creatorid=auth.uid() and not coalesce(g.isarchived,false)
    returning g.id,g.isarchived;
end;
$$;
revoke all on function public.divvy_close_group(uuid) from public, anon, authenticated, service_role;
grant execute on function public.divvy_close_group(uuid) to authenticated;
commit;
