-- Runs after recurring.sql. Fixture schema lacks this unrelated production column.
alter table public.divvies add column type text default 'trip', add column endedat timestamp without time zone;
\ir ../../supabase/migrations/20261215163000_recurrence_eligibility.sql
begin;
update public.divvies set is_fixed=true where id='00000000-0000-0000-0000-000000000010';
insert into public.divvy_expense_schedules(id,group_id,owner_id,description,category,amount_cents,participant_ids,frequency,every,start_on)
values ('10000000-0000-0000-0000-000000000099','00000000-0000-0000-0000-000000000010',
  '00000000-0000-0000-0000-000000000001','Private schedule','other',1001,
  array['00000000-0000-0000-0000-000000000001'::uuid,'00000000-0000-0000-0000-000000000002'::uuid],
  'monthly',1,date_trunc('month',statement_timestamp() at time zone 'America/Sao_Paulo')::date);
set local role authenticated;
do $$
declare
  a constant uuid := '00000000-0000-0000-0000-000000000001';
  b constant uuid := '00000000-0000-0000-0000-000000000002';
  g constant uuid := '00000000-0000-0000-0000-000000000010';
  month_start date := date_trunc('month',statement_timestamp() at time zone 'America/Sao_Paulo')::date;
begin
  perform set_config('test.uid',b::text,true);
  if exists (select from public.divvy_expense_schedules where group_id=g) then raise exception 'Raw schedule leak'; end if;
  if (select t.cents from public.divvy_personal_monthly_recurrences(month_start) t where t.group_id=g)
      is distinct from 500::bigint then raise exception 'Incorrect personal cents'; end if;
  if exists (select from public.divvy_project_recurrences(g,true)) then raise exception 'Unexpected close projection'; end if;
  perform set_config('test.uid','00000000-0000-0000-0000-000000000003',true);
  begin perform public.divvy_project_recurrences(g,false);
    raise exception 'Nonmember projection allowed';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
update public.divvies set is_fixed=false,isarchived=true,endedat=date_trunc('month',statement_timestamp() at time zone 'America/Sao_Paulo') + interval '3 hours' where id='00000000-0000-0000-0000-000000000010';
set local role authenticated;
do $$
declare
  a constant uuid := '00000000-0000-0000-0000-000000000001';
  b constant uuid := '00000000-0000-0000-0000-000000000002';
  g constant uuid := '00000000-0000-0000-0000-000000000010';
  s constant uuid := '10000000-0000-0000-0000-000000000099';
begin
  perform set_config('test.uid',b::text,true);
  if (select count(*) from public.divvy_project_recurrences(g,true)) <> 24
     or (select sum(amount_cents) from public.divvy_project_recurrences(g,true)) <> 12012
     or exists (select from public.divvy_project_recurrences(g,false)) then
    raise exception 'Expected 12 bounded months and exact allocation for two members';
  end if;
  perform set_config('test.uid',a::text,true);
  begin update public.divvy_expense_schedules set active=false where id=s;
    raise exception 'Archived legacy schedule was mutable';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
update public.divvies set isarchived=false where id='00000000-0000-0000-0000-000000000010';
set local role authenticated;
do $$
declare s constant uuid := '10000000-0000-0000-0000-000000000099';
begin
  perform set_config('test.uid','00000000-0000-0000-0000-000000000001',true);
  update public.divvy_expense_schedules set active=false where id=s;
  if not found then raise exception 'Legacy schedule cannot be paused'; end if;
  begin update public.divvy_expense_schedules set active=true where id=s;
    raise exception 'Legacy schedule could be resumed';
  exception when insufficient_privilege then null; end;
end $$;
rollback;
