-- Disposable PRE-departure schema only. The old self-delete path did not
-- preserve identities or require inactive recurrences. This is a legitimate
-- old-schema state, not a bypass of the new guards.
do $$
declare a constant uuid:='00000000-0000-0000-0000-000000000001';
 b constant uuid:='00000000-0000-0000-0000-000000000002';
 c constant uuid:='00000000-0000-0000-0000-000000000003';
 d constant uuid:='00000000-0000-0000-0000-000000000004';
 g constant uuid:='00000000-0000-0000-0000-000000000010';
 today date:=(statement_timestamp() at time zone 'America/Sao_Paulo')::date;
 removed integer;
begin
 insert into userprofiles(id,email) values(d,'test4@example.invalid');
 insert into divvy_members values(g,b,'member'),(g,c,'member');
 set local role authenticated; perform set_config('test.uid',a::text,true);
 insert into divvy_expense_schedules(group_id,description,category,amount_cents,participant_ids,frequency,every,start_on)
 values
 (g,'Base','other',1001,array[a],'monthly',1,today),
 (g,'Regra legada','other',1011,array[b],'monthly',1,today);
 perform set_config('test.uid',b::text,true);
 delete from divvy_members where divvy_id=g and user_id=b;
 get diagnostics removed=row_count;
 if removed<>1 or divvy_in_group(g) then raise exception 'Legacy departure fixture was not accepted'; end if;
 reset role; perform set_config('test.uid','',true);
 if not exists(select from divvy_expense_schedules where group_id=g and active and b=any(participant_ids))
 then raise exception 'Legacy active rule missing'; end if;
 raise notice 'Pre-upgrade own departure left one active referenced schedule: reproduced';
end $$;
