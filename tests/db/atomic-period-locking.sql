-- Run in a fresh disposable cluster with fixture.sql and a service_role.
alter table public.divvy_periods add column id uuid not null default gen_random_uuid() primary key;
alter table public.divvy_periods add column closed_at timestamptz;
alter table public.divvy_periods add unique(divvyid,period_from,period_to);
-- Seed test dates and an independent legacy lock before installing the migration.
insert into public.expenses(id,divvyid,paidbyuserid,amount,category,description,date,locked) values
('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000010','00000000-0000-0000-0000-000000000001',12,'other','Owned by first period','2026-12-04',false),
('10000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000010','00000000-0000-0000-0000-000000000001',12,'other','Covered by both periods','2026-12-06',false),
('10000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-000000000010','00000000-0000-0000-0000-000000000001',12,'other','Independently locked','2026-12-06',true),
('10000000-0000-0000-0000-000000000004','00000000-0000-0000-0000-000000000020','00000000-0000-0000-0000-000000000003',12,'other','Other group','2026-12-06',false);
insert into public.divvy_members values ('00000000-0000-0000-0000-000000000010','00000000-0000-0000-0000-000000000002','member')
on conflict do nothing;
\ir ../../supabase/migrations/20261215190000_atomic_period_locking.sql

-- Fail an expense-lock write after the period row was inserted.
alter table public.expenses add constraint inject_period_failure check (date<>date '2026-12-04' or not locked) not valid;
set role authenticated;
select set_config('test.uid','00000000-0000-0000-0000-000000000001',false);
do $$
declare g constant uuid:='00000000-0000-0000-0000-000000000010';
begin
  begin
    perform public.divvy_change_period(g,'close','2026-12-01','2026-12-10');
    raise exception 'Expected lock write failure';
  exception when check_violation then null;
  end;
  if exists(select 1 from public.divvy_periods where divvyid=g and period_from='2026-12-01') then
    raise exception 'Failed expense lock left a closed period';
  end if;
end $$;
reset role;
alter table public.expenses drop constraint inject_period_failure;

set role authenticated;
do $$
declare
  g constant uuid:='00000000-0000-0000-0000-000000000010';
  other_group constant uuid:='00000000-0000-0000-0000-000000000020';
  admin constant uuid:='00000000-0000-0000-0000-000000000001';
  regular constant uuid:='00000000-0000-0000-0000-000000000002';
  first_id uuid;
  second_id uuid;
  response jsonb;
begin
  perform set_config('test.uid',regular::text,false);
  begin
    perform public.divvy_change_period(g,'close','2026-12-01','2026-12-10');
    raise exception 'Regular member attempted a privileged period change';
  exception when insufficient_privilege then null;
  end;
  perform set_config('test.uid',admin::text,false);
  response:=public.divvy_change_period(g,'close','2026-12-01','2026-12-10');
  first_id:=(response->>'id')::uuid;
  if response->>'status'<>'closed' or first_id is null then raise exception 'Close receipt missing';end if;
  if (select closed_by from public.divvy_periods where id=first_id) is distinct from admin then raise exception 'Closing account was not recorded';end if;
  response:=public.divvy_change_period(g,'close','2026-12-05','2026-12-20');
  second_id:=(response->>'id')::uuid;
  if (select count(*) from public.expenses where divvyid=g and locked) <> 3 then raise exception 'Close did not lock all in range';end if;
  begin
    perform public.divvy_change_period(g,'close','2026-12-01','2026-12-10');
    raise exception 'Duplicate close should be rejected' using errcode='22000';
  exception when raise_exception then null;
  end;
  begin
    perform public.divvy_change_period(other_group,'reopen',p_period=>first_id);
    raise exception 'Non-member tried to change a different group';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.divvy_change_period(g,'reopen',p_period=>gen_random_uuid());
    raise exception 'Wrong period should not be copied into another group';
  exception when no_data_found then null;
  end;
  response:=public.divvy_change_period(g,'reopen',p_period=>first_id);
  if response->>'status'<>'open' or response->>'reopened_at' is null then raise exception 'Reopen receipt missing';end if;
  if (select count(*) from public.expenses where divvyid=g and locked) <> 2 then raise exception 'Reopen lost overlapping or independent lock';end if;
  perform public.divvy_change_period(g,'reopen',p_period=>second_id);
  if (select count(*) from public.expenses where divvyid=g and locked) <> 1
     or not exists (select 1 from public.expenses where id='10000000-0000-0000-0000-000000000003' and locked) then
    raise exception 'Reopen removed the independent lock or left an owned lock';
  end if;
  response:=public.divvy_change_period(g,'close','2026-12-01','2026-12-10');
  if (response->>'id')::uuid<>first_id then raise exception 'Same interval should reuse reopened period row';end if;
  begin
    insert into public.expenses(divvyid,paidbyuserid,amount,category,description,date)
      values(g,admin,1,'other','Prevent a new expense in a closed period','2026-12-05');
    raise exception 'In-range creation should be rejected' using errcode='22000';
  exception when raise_exception then null;
  end;
  perform public.divvy_change_period(g,'reopen',p_period=>first_id);
end $$;
reset role;
do $$
begin
  if exists(select 1 from public.expenses where id='10000000-0000-0000-0000-000000000004' and locked) then
    raise exception 'Another group expense changed';
  end if;
  if has_function_privilege('anon','public.divvy_change_period(uuid,text,date,date,uuid)','execute')
    or has_function_privilege('service_role','public.divvy_change_period(uuid,text,date,date,uuid)','execute')
    or has_table_privilege('authenticated','public.divvy_periods','insert')
    or not has_table_privilege('authenticated','public.divvy_periods','select')
    or has_schema_privilege('authenticated','divvy_period_private','usage') then
    raise exception 'Unexpected grants';
  end if;
end $$;
