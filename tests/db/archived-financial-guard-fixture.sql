-- Synthetic data only, applies after the member departure migration.
-- One balanced expense/split and an active future schedule, a closed period
-- with no expenses, and separate groups to prove unrelated writes still work.
insert into expenses(id,divvyid,paidbyuserid,amount,category,description,date,currency)
values('26000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000010',
 '00000000-0000-0000-0000-000000000001',10,'other','archive fixture',current_date,'BRL');
insert into expensesplits values('26000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001',10);
insert into divvy_periods(id,divvyid,period_from,period_to,status,closed_at)
values('26000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000010','2020-01-01','2020-01-31','closed',now());
insert into divvy_members values('00000000-0000-0000-0000-000000000010','00000000-0000-0000-0000-000000000002','member');
insert into divvy_expense_schedules(id,group_id,owner_id,description,category,amount_cents,participant_ids,frequency,every,start_on)
values('26000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-000000000010',
 '00000000-0000-0000-0000-000000000001','Synthetic forecast','other',1001,
 array['00000000-0000-0000-0000-000000000001'::uuid,'00000000-0000-0000-0000-000000000002'::uuid],
 'monthly',1,(statement_timestamp() at time zone 'America/Sao_Paulo')::date);
insert into expense_attachments(divvyid,expenseid,uploadedbyuserid,path)
values('00000000-0000-0000-0000-000000000010','26000000-0000-0000-0000-000000000001',
 '00000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000010/26000000-0000-0000-0000-000000000001/fixture.pdf');
