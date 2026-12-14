-- Executed only in the disposable test cluster.
alter table public.divvies add column isarchived boolean default false;
grant select on public.divvies to authenticated;
\ir ../../supabase/migrations/20261214150256_divvy_recurrence.sql

begin;
insert into divvy_expense_schedules(id,group_id,owner_id,description,category,amount_cents,participant_ids,frequency,every,start_on)
select ('10000000-0000-0000-0000-00000000000'||i)::uuid,
  '00000000-0000-0000-0000-000000000010','00000000-0000-0000-0000-000000000001','Recurring '||i,'other',
  case when i=3 then 666 else 1001 end,
  case when i=3 then array['00000000-0000-0000-0000-000000000001'::uuid]
    else array['00000000-0000-0000-0000-000000000002'::uuid,'00000000-0000-0000-0000-000000000001'::uuid] end,
  'monthly',1, case when i=1 then date '2025-03-31' when i=2 then date '2025-01-15'
    when i=4 then current_date+7 else date '2025-03-12' end
from generate_series(1,4) i;
set local role authenticated;

do $$
declare
  a constant uuid := '00000000-0000-0000-0000-000000000001';
  b constant uuid := '00000000-0000-0000-0000-000000000002';
  outsider constant uuid := '00000000-0000-0000-0000-000000000003';
  g constant uuid := '00000000-0000-0000-0000-000000000010';
  s constant uuid := '10000000-0000-0000-0000-000000000001';
  closed constant uuid := '10000000-0000-0000-0000-000000000002';
  bad constant uuid := '10000000-0000-0000-0000-000000000003';
  future constant uuid := '10000000-0000-0000-0000-000000000004';
  saved uuid;
  tomorrow date := (statement_timestamp() at time zone 'America/Sao_Paulo')::date + 1;
begin
  if has_function_privilege('anon','public.divvy_run_expense_schedule(uuid,uuid,date)','EXECUTE')
     or has_table_privilege('anon','public.divvy_expense_schedules','SELECT') then
     raise exception 'Access without session';
  end if;
  perform set_config('test.uid',b::text,true);
  if exists(select from divvy_expense_schedules) then raise exception 'Owner privacy denied'; end if;
  begin
    perform divvy_run_expense_schedule(g,s,'2025-03-31');
    raise exception 'Member ran another owner schedule';
  exception when no_data_found then null; end;
  perform set_config('test.uid',outsider::text,true);
  begin
    perform divvy_run_expense_schedule(g,s,'2025-03-31');
    raise exception 'Outsider ran schedule';
  exception when insufficient_privilege then null; end;
  perform set_config('test.uid',a::text,true);

  insert into divvy_expense_schedules(group_id,description,category,amount_cents,participant_ids,frequency,every,start_on)
  values(g,'Tomorrow','other',100,array[a,b],'daily',2,tomorrow);
  if not exists(select 1 from divvy_expense_schedules where description='Tomorrow' and next_on=tomorrow) then
    raise exception 'Creation did not start at the requested date';
  end if;
  begin
    insert into divvy_expense_schedules(group_id,description,category,amount_cents,participant_ids,frequency,every,start_on)
    values(g,'Outsider','other',100,array[a,outsider],'monthly',1,tomorrow);
    raise exception 'Nonmember participant accepted';
  exception when insufficient_privilege then null; end;
  begin
    update divvy_expense_schedules set next_on=tomorrow where id=s;
    raise exception 'Direct cursor write accepted';
  exception when insufficient_privilege then null; end;
  update divvy_expense_schedules set active=false where id=s;
  begin
    perform divvy_run_expense_schedule(g,s,'2025-03-31');
    raise exception 'Paused recurrence generated' using errcode='XX000';
  exception when raise_exception then null; end;
  update divvy_expense_schedules set active=true where id=s;
  saved := (divvy_run_expense_schedule(g,s,'2025-03-31')->>'id')::uuid;
  if (select next_on from divvy_expense_schedules where id=s) <> '2025-04-30'::date
     or (select array_agg(amountowed order by participantuserid) from expensesplits where expenseid=saved)
        is distinct from array[5.01,5.00]::numeric[]
     or not exists(select 1 from expenses where id=saved and date='2025-03-31' and paidbyuserid=a) then
    raise exception 'Incorrect generated expense, allocation, or month end';
  end if;
  begin
    perform divvy_run_expense_schedule(g,s,'2025-03-31');
    raise exception 'Duplicate expense generated' using errcode='XX000';
  exception when raise_exception then null; end;
  perform divvy_run_expense_schedule(g,s,'2025-04-30');
  if (select next_on from divvy_expense_schedules where id=s) <> '2025-05-31'::date then
    raise exception 'Original day of month lost';
  end if;
  begin
    perform divvy_run_expense_schedule(g,closed,'2025-01-15');
    raise exception 'Closed period accepted' using errcode='XX000';
  exception when raise_exception then null; end;
  begin
    perform divvy_run_expense_schedule(g,bad,'2025-03-12');
    raise exception 'Forced error did not roll back';
  exception when check_violation then null; end;
  begin
    perform divvy_run_expense_schedule(g,future,(select next_on from divvy_expense_schedules where id=future));
    raise exception 'Future expense accepted' using errcode='XX000';
  exception when raise_exception then null; end;

  if (select next_on from divvy_expense_schedules where id=closed)<>'2025-01-15'::date
     or (select next_on from divvy_expense_schedules where id=bad)<>'2025-03-12'::date
     or (select count(*) from expenses where description='Recurring 1')<>2
     or exists(select 1 from expenses where description in ('Recurring 2','Recurring 3','Recurring 4')) then
    raise exception 'Transaction state is inconsistent';
  end if;
end;
$$;
rollback;

do $$
begin
  if divvy_recurrence_private.next_date('2024-02-29','2024-02-29','yearly',1) <> '2025-02-28'
     or divvy_recurrence_private.next_date('2024-02-29','2027-02-28','yearly',1) <> '2028-02-29'
     or divvy_recurrence_private.next_date('2025-01-01','2025-03-01','weekly',2) <> '2025-03-15'
     or divvy_recurrence_private.next_date('2025-01-01','2025-12-31','daily',2) <> '2026-01-02' then
    raise exception 'Calendar computation failed';
  end if;
end;
$$;
