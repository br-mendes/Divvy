do $$
begin
 if (select count(*) from divvy_members where role='owner')<>2 or
    (select count(*) from divvymembers where role='admin')<>2 then raise exception 'Owner alignment failed'; end if;
 begin
   insert into divvies(id,creatorid) values('00000000-0000-0000-0000-000000000040','00000000-0000-0000-0000-000000000004');
   raise exception 'Missing profile accepted' using errcode='XX000';
 exception when sqlstate 'P0001' then null; end;
 if exists(select from divvies where id::text like '%40') then raise exception 'Partial group creation'; end if;
 insert into divvies(id,creatorid) values('00000000-0000-0000-0000-000000000030','00000000-0000-0000-0000-000000000003');
 if not exists(select from divvymembers where divvyid::text like '%30' and role='admin') then raise exception 'No owner'; end if;
end $$;

set role authenticated;
do $$
declare
  g uuid:='00000000-0000-0000-0000-000000000010';
  other_group uuid:='00000000-0000-0000-0000-000000000020';
  a text:='00000000-0000-0000-0000-000000000001';
  b text:='00000000-0000-0000-0000-000000000002';
  c text:='00000000-0000-0000-0000-000000000003';
  token uuid;
  other_token uuid;
  old_token uuid;
begin
  perform set_config('test.uid',a,true);
  delete from divvy_members where user_id=a::uuid;
  if found then raise exception 'Creator left'; end if;
  old_token:=divvy_invite(g,'test2@example.invalid');
  token:=divvy_invite(g,'Test2@example.invalid');
  if token=old_token then raise exception 'Link was not rotated'; end if;
  perform set_config('test.uid',c,true);
  other_token:=divvy_invite(other_group,'test2@example.invalid');
  if divvy_invite_name(token) is not null then raise exception 'Unexpected preview'; end if;
  begin
    perform divvy_redeem(token);
    raise exception 'Wrong recipient accepted';
  exception when insufficient_privilege then null; end;
  perform set_config('test.uid',b,true);
  if exists(select from divvy_members) then raise exception 'Unexpected visibility'; end if;
  begin
    perform divvy_redeem(old_token);
    raise exception 'Old link accepted';
  exception when insufficient_privilege then null; end;
  if divvy_invite_name(token) is distinct from 'Example' then raise exception 'Missing preview'; end if;
  if divvy_redeem(token)<>g then raise exception 'Redemption failed'; end if;
  if (select count(*) from divvy_members where divvy_id=g)<>2 or
    exists(select from divvy_members where divvy_id=other_group) or
    not divvy_in_group(g) or divvy_in_group(other_group) then raise exception 'Incorrect group scope'; end if;
  if divvy_invite_name(other_token) is distinct from 'Example' then raise exception 'Independent invite was consumed'; end if;
  perform set_config('test.uid',c,true);
  if (select count(*) from divvy_members where divvy_id=other_group)<>1 or
    exists(select from divvy_members where divvy_id=g) then raise exception 'Incorrect independent roster'; end if;
  perform set_config('test.uid',b,true);
  if divvy_invite_name(token) is not null then raise exception 'Unexpected preview'; end if;
  begin
    perform divvy_redeem(token);
    raise exception 'Duplicate acceptance';
  exception when insufficient_privilege then null; end;
  begin
    perform divvy_invite(g,'test3@example.invalid');
    raise exception 'Member invited another user';
  exception when insufficient_privilege then null; end;
  if has_table_privilege('authenticated','public.divvyinvites','SELECT') then raise exception 'Invitation listing'; end if;
  if has_table_privilege('authenticated','public.divvy_members','INSERT') then raise exception 'Direct insert'; end if;
  delete from divvy_members where user_id=b::uuid;
  if exists(select from divvy_members) then raise exception 'Access after leaving'; end if;
  perform set_config('test.uid',a,true);
  token:=divvy_invite(g,'test2@example.invalid');
  perform set_config('test.uid',b,true);
  if divvy_redeem(token) is distinct from g then raise exception 'Reissued invitation used wrong group'; end if;
  perform set_config('test.accepted_invite',token::text,false);
  perform set_config('test.independent_invite',other_token::text,false);
end $$;
reset role;

-- Read write-side state only as the fixture administrator, never as the app role.
do $$
begin
 if not exists(select from divvyinvites i where i.id=current_setting('test.accepted_invite')::uuid
     and i.divvyid='00000000-0000-0000-0000-000000000010' and i.status='accepted'
     and i.acceptedby='00000000-0000-0000-0000-000000000002' and i.acceptedat is not null) then
   raise exception 'Accepted status not persisted';
 end if;
 if not exists(select from divvyinvites i where i.id=current_setting('test.independent_invite')::uuid
     and i.divvyid='00000000-0000-0000-0000-000000000020' and i.status='pending'
     and i.acceptedby is null and i.acceptedat is null) then
   raise exception 'Independent invitation state changed';
 end if;
end $$;

-- Both expiry and confirmed email are required, including for preview.
set role authenticated;
select set_config('test.uid','00000000-0000-0000-0000-000000000001',false);
select divvy_invite('00000000-0000-0000-0000-000000000010','test3@example.invalid') as candidate \gset
reset role;
update auth.users set email_confirmed_at=null where email='test3@example.invalid';
set role authenticated;
select set_config('test.uid','00000000-0000-0000-0000-000000000003',false);
select set_config('test.invite', :'candidate',false);
do $$
begin
  perform divvy_redeem(current_setting('test.invite')::uuid);
  raise exception 'Unconfirmed user';
exception when insufficient_privilege then null; end $$;
reset role;
update auth.users set email_confirmed_at=now() where email='test3@example.invalid';
update divvyinvites set expiresat=timezone('UTC',now()) - interval '1 hour' where id=:'candidate';
set role authenticated;
do $$
begin
  perform divvy_redeem(current_setting('test.invite')::uuid);
  raise exception 'Expired invite';
exception when insufficient_privilege then null; end $$;
reset role;
