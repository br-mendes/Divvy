-- Synthetic deletion-cascade regression. Never load in the live database.
\set ON_ERROR_STOP on
begin;
create schema fixture_account_audit;
set local search_path = fixture_account_audit, pg_catalog;
create table users (id integer primary key);
create table profiles (id integer primary key references users(id) on delete cascade);
create table methods (id integer primary key, owner_id integer not null references profiles(id) on delete cascade);
create table audit (
  method_id integer not null,
  owner_id integer not null references users(id) on delete cascade,
  action text not null check (action='deleted'),
  recorded_at timestamptz not null default now()
);
insert into users values (1);
insert into profiles values (1);
insert into methods values (10,1),(11,1);
create function fixture_log_method() returns trigger language plpgsql
set search_path = fixture_account_audit, pg_catalog as $$
begin
  insert into audit(method_id,owner_id,action) values(old.id,old.owner_id,'deleted');
  return null;
end;
$$;
create trigger fixture_log_method after delete on methods for each row execute function fixture_log_method();
do $$
begin
  begin
    delete from users where id=1;
    raise exception 'A global trigger unexpectedly allowed the account cascade';
  exception when foreign_key_violation then null;
  end;
  if (select count(*) from methods)<>2 or (select count(*) from users)<>1 or exists(select 1 from audit) then
    raise exception 'Account deletion was not fully rolled back';
  end if;
end;
$$;
drop trigger fixture_log_method on methods;
drop function fixture_log_method();

-- Simulate an already-authorized owner; this is not a callable production RPC.
select id from users where id=1 for key share;
with removed as (
  delete from methods where id=10 and owner_id=1 returning id,owner_id
)
insert into audit(method_id,owner_id,action) select id,owner_id,'deleted' from removed;
alter table audit add constraint simulated_failure check (method_id<>11);
do $$
begin
  if exists(select 1 from methods where id=10)
    or (select count(*) from audit where method_id=10 and owner_id=1 and action='deleted')<>1 then
    raise exception 'Explicit delete and event did not complete together';
  end if;
  begin
    with removed as (delete from methods where id=11 and owner_id=1 returning id,owner_id)
    insert into audit(method_id,owner_id,action) select id,owner_id,'deleted' from removed;
    raise exception 'The simulated audit rejection did not abort the change';
  exception when check_violation then null;
  end;
  if not exists(select 1 from methods where id=11) then raise exception 'Method loss on audit error'; end if;
end;
$$;
delete from users where id=1;
do $$
begin
  if exists(select 1 from users) or exists(select 1 from profiles) or exists(select 1 from methods) or exists(select 1 from audit) then
    raise exception 'Account, method or event survived the account cascade';
  end if;
end;
$$;
rollback;
