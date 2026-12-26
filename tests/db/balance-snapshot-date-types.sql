-- Respect the complete civil day for a legacy timestamp without time zone,
-- but fail closed when an actual timestamp-with-zone does not have a chosen
-- civil date policy. No data changes survive this schema rehearsal.
begin;
alter table public.expenses alter column date type timestamp using date::timestamp;
update public.expenses set date=timestamp '2026-12-31 23:59:59.999999' where date=timestamp '2026-12-31';
set local role authenticated;
select set_config('test.uid','00000000-0000-0000-0000-000000000001',true);
do $$begin
 if (divvy_balance_snapshot('00000000-0000-0000-0000-000000000010','2026-12-01','2026-12-31',false)->>'expenseCount')::int<>2
 then raise exception 'Timestamp final-day expense missing'; end if;
end$$;
reset role;
select set_config('test.uid','',true);
alter table public.expenses alter column date type timestamptz using date at time zone 'UTC';
set local role authenticated;
select set_config('test.uid','00000000-0000-0000-0000-000000000001',true);
do $$begin
 begin perform divvy_balance_snapshot('00000000-0000-0000-0000-000000000010',null,'2026-12-31',false);
 raise exception 'Ambiguous zoned date accepted'; exception when sqlstate 'P1542' then null; end;
 if (divvy_balance_snapshot('00000000-0000-0000-0000-000000000010',null,null,false)->>'expenseCount')::int<>4
 then raise exception 'Unbounded timestamp balance changed'; end if;
end$$;
rollback;
