-- Fixture only. Run in a disposable database with three unused role names.
begin;
create role audit_fixture_anon;
create role audit_fixture_auth;
create role audit_fixture_writer;
create schema audit_fixture;
create table audit_fixture.users (id integer primary key);
create table audit_fixture.profiles (id integer primary key references audit_fixture.users on delete cascade);
create table audit_fixture.methods (
  id integer primary key,
  user_id integer not null references audit_fixture.profiles on delete cascade,
  fixture_sensitive text
);
create table audit_fixture.events (
  method_id integer not null,
  user_id integer not null references audit_fixture.users on delete cascade,
  action text not null check (action = 'deleted'),
  captured_at timestamptz not null default now()
);
alter table audit_fixture.events enable row level security;
create policy writer_events on audit_fixture.events for insert to audit_fixture_writer with check (true);
insert into audit_fixture.users values (1),(2);
insert into audit_fixture.profiles values (1),(2);
insert into audit_fixture.methods values (11,1,'synthetic only'),(12,1,'synthetic only'),(21,2,'synthetic only');

grant usage on schema audit_fixture to audit_fixture_anon,audit_fixture_auth,audit_fixture_writer;
grant select (id) on audit_fixture.users to audit_fixture_writer;
-- PostgreSQL requires UPDATE privilege on at least one column for a locking SELECT.
grant update (id) on audit_fixture.users to audit_fixture_writer;
grant select (id,user_id),delete on audit_fixture.methods to audit_fixture_writer;
grant insert (method_id,user_id,action) on audit_fixture.events to audit_fixture_writer;
-- Only this fixture simulates request identity with a GUC. It is NOT a production authentication mechanism.
create function audit_fixture.remove_method(target integer) returns boolean
language plpgsql security definer set search_path=pg_catalog as $rpc$
declare subject integer := nullif(current_setting('audit_fixture.subject',true),'')::integer;
declare affected integer;
begin
  if subject is null then return false; end if;
  perform 1 from audit_fixture.users where id=subject for key share;
  if not found then return false; end if;
  with removed as (
    delete from audit_fixture.methods where id=target and user_id=subject returning id,user_id
  )
  insert into audit_fixture.events(method_id,user_id,action)
    select id,user_id,'deleted' from removed;
  get diagnostics affected=row_count;
  return affected=1;
end;
$rpc$;
alter function audit_fixture.remove_method(integer) owner to audit_fixture_writer;
revoke all on function audit_fixture.remove_method(integer) from PUBLIC;
grant execute on function audit_fixture.remove_method(integer) to audit_fixture_auth;

set local role audit_fixture_anon;
do $t$ begin
  perform audit_fixture.remove_method(11);
  raise exception 'anonymous had EXECUTE';
exception when insufficient_privilege then null;
end $t$;
reset role;
set local role audit_fixture_auth;
do $t$
begin
  if audit_fixture.remove_method(11) then raise exception 'subjectless operation accepted'; end if;
  perform set_config('audit_fixture.subject','2',true);
  if audit_fixture.remove_method(11) then raise exception 'incorrect owner accepted'; end if;
  if has_table_privilege(current_user,'audit_fixture.methods','DELETE') or
     has_table_privilege(current_user,'audit_fixture.events','INSERT') or
     has_table_privilege(current_user,'audit_fixture.events','SELECT') then
    raise exception 'unexpected direct privileges';
  end if;
  perform set_config('audit_fixture.subject','1',true);
  if not audit_fixture.remove_method(11) then raise exception 'owner rejected'; end if;
  if audit_fixture.remove_method(11) then raise exception 'repeat recorded success'; end if;
end $t$;
reset role;
do $t$ begin
  if (select count(*) from audit_fixture.events where method_id=11 and user_id=1 and action='deleted' and captured_at is not null) <> 1
     or (select count(*) from audit_fixture.events) <> 1
     or exists (select 1 from audit_fixture.methods where id=11)
     or not exists (select 1 from audit_fixture.methods where id=21) then
    raise exception 'audit metadata or ownership invariant failed';
  end if;
end $t$;
delete from audit_fixture.users where id=1;
do $t$ begin
  if exists (select 1 from audit_fixture.events) or exists (select 1 from audit_fixture.methods where user_id=1)
    or not exists (select 1 from audit_fixture.methods where user_id=2) then
     raise exception 'account cleanup cascade not preserved';
  end if;
end $t$;
rollback;
