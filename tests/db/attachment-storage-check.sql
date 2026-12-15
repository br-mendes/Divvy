set role authenticated;
select set_config('test.uid','00000000-0000-0000-0000-000000000001',false);
insert into storage.objects(bucket_id,name) values
 ('expense-attachments','00000000-0000-0000-0000-000000000010/00000000-0000-0000-0000-000000000040/ok.pdf');
do $$ begin
 if (select count(*) from storage.objects) <> 2 then raise exception 'owner visibility'; end if;
end $$;
reset role;
set role authenticated;
select set_config('test.uid','00000000-0000-0000-0000-000000000002',false);
do $$ begin
 if (select count(*) from storage.objects) <> 2 then raise exception 'member visibility'; end if;
 begin
 insert into storage.objects(bucket_id,name) values
 ('expense-attachments','00000000-0000-0000-0000-000000000010/00000000-0000-0000-0000-000000000040/denied.pdf');
 raise exception 'unexpected insert';
 exception when insufficient_privilege then null;
 end;
 if (select count(*) from storage.objects) <> 2 then raise exception 'denied insert should not persist'; end if;
end $$;
reset role;
set role anon;
do $$ begin
 if (select count(*) from storage.objects) <> 1 then raise exception 'anonymous must not read new bucket; legacy fixture unchanged'; end if;
end $$;
reset role;
insert into divvy_periods values ('00000000-0000-0000-0000-000000000010','2026-10-01','2026-10-01','closed');
set role authenticated;
select set_config('test.uid','00000000-0000-0000-0000-000000000001',false);
do $$ begin
 delete from storage.objects where bucket_id='expense-attachments';
 if found then raise exception 'closed period deletion'; end if;
end $$;
reset role;
delete from divvy_periods;
set role authenticated;
select set_config('test.uid','00000000-0000-0000-0000-000000000001',false);
insert into expense_attachments(divvyid,expenseid,uploadedbyuserid,bucket,path)
values ('00000000-0000-0000-0000-000000000010','00000000-0000-0000-0000-000000000040','00000000-0000-0000-0000-000000000001',
'expense-attachments','00000000-0000-0000-0000-000000000010/00000000-0000-0000-0000-000000000040/ok.pdf');
do $$ begin
 begin
 insert into expense_attachments(divvyid,expenseid,uploadedbyuserid,bucket,path)
 values ('00000000-0000-0000-0000-000000000020','00000000-0000-0000-0000-000000000040','00000000-0000-0000-0000-000000000001',
 'expense-attachments','00000000-0000-0000-0000-000000000010/00000000-0000-0000-0000-000000000040/ok.pdf');
 raise exception 'metadata group integrity failed';
 exception when insufficient_privilege then null;
 end;
 update expense_attachments set path='ignored';
 if found then raise exception 'metadata update should be blocked'; end if;
end $$;
