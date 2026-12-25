begin;

-- A STABLE, invoker-scoped scalar result uses the snapshot of the calling
-- statement for membership, row selection, limits and serialization.
create function public.divvy_expense_csv_snapshot(p_group uuid, p_from date, p_to date)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare
  actor uuid := auth.uid();
  date_type regtype;
  result jsonb;
  total bigint;
  raw_bytes bigint;
begin
  if actor is null or p_group is null or not public.divvy_in_group(p_group) then
    raise exception using errcode='P1491', message='CSV access denied';
  end if;
  if (p_from is not null and (not isfinite(p_from) or p_from < date '0001-01-01' or p_from > date '9999-12-31')) or
     (p_to is not null and (not isfinite(p_to) or p_to < date '0001-01-01' or p_to > date '9999-12-31')) or
     p_from > p_to then
    raise exception using errcode='P1492', message='Unsupported CSV period';
  end if;
  select atttypid::regtype into date_type from pg_catalog.pg_attribute
    where attrelid='public.expenses'::regclass and attname='date' and attnum>0 and not attisdropped;
  -- DATE and legacy civil timestamps without timezone share inclusive days.
  -- Do not guess a timezone for bounded timestamptz or noncanonical types.
  if date_type is null or date_type not in ('date'::regtype,'timestamp without time zone'::regtype,'timestamp with time zone'::regtype)
     or (date_type='timestamp with time zone'::regtype and (p_from is not null or p_to is not null)) then
    raise exception using errcode='P1492', message='Unsupported CSV date schema';
  end if;

  with source as materialized (
    select e.id,e.divvyid,e.date,e.description,e.category,
      pg_catalog.trim_scale(e.amount::numeric)::text as amount,e.currency,e.locked
    from public.expenses e
    where e.divvyid=p_group
      and (p_from is null or e.date>=p_from)
      and (p_to is null or e.date<p_to+1)
    limit 5001
  ), measured as (
    select count(*) as n,
           coalesce(sum(
             octet_length(id::text)::bigint
             + coalesce(octet_length(to_jsonb(date)#>>'{}'),0)
             + coalesce(octet_length(description),0)
             + coalesce(octet_length(category),0)
             + coalesce(octet_length(amount),0)
             + coalesce(octet_length(currency),0)
           ),0)::bigint as raw
      from source
  )
  select n,raw,case when n<=5000 and raw<=4194304 then
    jsonb_build_object('divvyId',p_group,'userId',actor,'from',p_from,'to',p_to,
      'count',n,'rows',(select coalesce(jsonb_agg(to_jsonb(s) order by s.date desc nulls last,s.id),'[]'::jsonb) from source s))
    end into total,raw_bytes,result from measured;

  if total>5000 or raw_bytes>4194304 then
    raise exception using errcode='P1490', message='CSV limit exceeded';
  end if;
  -- The API also checks the final UTF-8 CSV bytes, including escaping,
  -- BOM and delimiters. Allow no unbounded structured transport.
  if result is null or octet_length(result::text)>33554432 then
    raise exception using errcode='P1490', message='CSV transport limit exceeded';
  end if;
  return result;
end
$$;
revoke all on function public.divvy_expense_csv_snapshot(uuid,date,date) from public,anon;
grant execute on function public.divvy_expense_csv_snapshot(uuid,date,date) to authenticated;

commit;
