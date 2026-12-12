-- One-time bridge for the verified creator-only baseline. Run in staging first.
begin;
set local lock_timeout = '5s';
lock table public.divvies,public.divvy_members,public.divvymembers,public.divvyinvites
  in share row exclusive mode;

-- Fail closed if membership changed since review. Never infer a role from email.
do $$
begin
  if exists (select from public.divvy_members m left join public.divvies d on d.id=m.divvy_id
      where d.creatorid is distinct from m.user_id or m.role <> 'owner')
    or exists (select from public.divvymembers m left join public.divvies d on d.id=m.divvyid
      where d.creatorid is distinct from m.userid or m.role <> 'admin')
    or exists (select from public.divvies d left join public.userprofiles p on p.id=d.creatorid
      where p.id is null or nullif(trim(p.email),'') is null)
    or exists (select from public.divvyinvites where status='pending' and expiresat > timezone('UTC',now()))
  then raise exception 'Review changed memberships, profiles or active invitations before migration'; end if;
end $$;

-- Keep legacy readers working. The current table is the single write source.
insert into public.divvy_members(divvy_id,user_id,role)
select id,creatorid,'owner' from public.divvies on conflict(divvy_id,user_id) do nothing;
insert into public.divvymembers(divvyid,userid,email,role)
select d.id,d.creatorid,p.email,'admin' from public.divvies d join public.userprofiles p on p.id=d.creatorid
on conflict(divvyid,userid) do nothing;

create or replace function public.divvy_mirror_member() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if tg_op='DELETE' then
    delete from public.divvymembers where divvyid=old.divvy_id and userid=old.user_id;
    return old;
  end if;
  if tg_op='UPDATE' and (old.divvy_id,old.user_id) is distinct from (new.divvy_id,new.user_id) then
    raise exception 'Membership identity is immutable';
  end if;
  insert into public.divvymembers(divvyid,userid,email,role)
    select new.divvy_id,new.user_id,p.email,case when new.role in ('owner','admin') then 'admin' else 'member' end
    from public.userprofiles p where p.id=new.user_id
    on conflict(divvyid,userid) do update set role=excluded.role;
  if not found then raise exception 'Profile required'; end if;
  return new;
end $$;
revoke all on function public.divvy_mirror_member() from public,anon,authenticated;
create trigger divvy_mirror_member after insert or update or delete on public.divvy_members
for each row execute function public.divvy_mirror_member();

-- Retain one creator trigger. Its membership and group commit or roll back together.
drop trigger if exists _divvy_members_autojoin_tg on public.divvies;
drop trigger if exists trg_divvies_membership on public.divvies;
create or replace function public.divvy_owner_on_create() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  insert into public.divvy_members(divvy_id,user_id,role) values(new.id,new.creatorid,'owner');
  return new;
end $$;
revoke all on function public.divvy_owner_on_create() from public,anon,authenticated;
create trigger trg_divvies_membership after insert on public.divvies
for each row execute function public.divvy_owner_on_create();

-- The predicate can only answer for the current caller.
create or replace function public.divvy_in_group(p_group uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select from public.divvy_members where divvy_id=p_group and user_id=auth.uid())
$$;
revoke all on function public.divvy_in_group(uuid) from public,anon;
grant execute on function public.divvy_in_group(uuid) to authenticated;
alter table public.divvy_members enable row level security;
create policy divvy_roster on public.divvy_members for select to authenticated
  using (public.divvy_in_group(divvy_id));
create policy keep_creator on public.divvy_members as restrictive for delete to authenticated
  using (role <> 'owner' and user_id=(select auth.uid()));
revoke insert,update,truncate on public.divvy_members from public,anon,authenticated;
revoke insert,update,delete,truncate on public.divvymembers from public,anon,authenticated;
revoke all on public.divvyinvites from public,anon,authenticated;

-- Remove client access to superseded entry points, without dropping dependencies.
do $$
declare f regprocedure;
begin
  for f in select oid::regprocedure from pg_proc
    where pronamespace='public'::regnamespace and proname in
    ('ensure_divvy_membership','accept_divvy_invite','upsert_divvy_invite','get_invite_info','cancel_divvy_invite','create_divvy')
  loop execute format('revoke execute on function %s from public,anon,authenticated',f); end loop;
end $$;

create or replace function public.divvy_invite(p_group uuid,p_email text) returns uuid
language plpgsql security definer set search_path='' set timezone='UTC' as $$
declare token uuid; recipient text := lower(trim(p_email));
begin
  if auth.uid() is null or not exists(select from public.divvy_members where divvy_id=p_group
      and user_id=auth.uid() and role in ('owner','admin')) then
    raise exception 'Forbidden' using errcode='42501';
  end if;
  if recipient is null or length(recipient)>254 or recipient !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$' then
    raise exception 'Invalid address' using errcode='22023';
  end if;
  insert into public.divvyinvites(id,divvyid,invitedemail,invitedbyuserid,status,expiresat)
    values(gen_random_uuid(),p_group,recipient,auth.uid(),'pending',now()+interval '7 days')
    on conflict(divvyid,invitedemail) do update
      set id=excluded.id,invitedbyuserid=excluded.invitedbyuserid,status='pending',
          expiresat=excluded.expiresat,createdat=now(),acceptedat=null,acceptedby=null
    returning id into token;
  return token;
end $$;

create or replace function public.divvy_redeem(p_token uuid) returns uuid
language plpgsql security definer set search_path='' set timezone='UTC' as $$
declare invitation public.divvyinvites%rowtype; actor uuid:=auth.uid();
begin
  select i.* into invitation from public.divvyinvites i
    join auth.users u on u.id=actor and u.email_confirmed_at is not null
      and lower(u.email)=lower(i.invitedemail)
    join public.divvy_members issuer on issuer.user_id=i.invitedbyuserid
      and issuer.divvy_id=i.divvyid and issuer.role in ('admin','owner')
    where i.id=p_token and i.status='pending' and i.expiresat>clock_timestamp()
    for update of i;
  if not found then raise exception 'Unavailable invitation' using errcode='42501'; end if;
  insert into public.divvy_members(divvy_id,user_id,role) values(invitation.divvyid,actor,'member')
    on conflict(divvy_id,user_id) do nothing;
  update public.divvyinvites set status='accepted',acceptedby=actor,acceptedat=now() where id=p_token;
  return invitation.divvyid;
end $$;
revoke all on function public.divvy_invite(uuid,text),public.divvy_redeem(uuid) from public,anon;
grant execute on function public.divvy_invite(uuid,text),public.divvy_redeem(uuid) to authenticated;
create or replace function public.divvy_invite_name(p_token uuid) returns text
language sql stable security definer set search_path='' set timezone='UTC' as $$
  select d.name from public.divvyinvites i
    join public.divvies d on d.id=i.divvyid
    join auth.users u on u.id=auth.uid() and u.email_confirmed_at is not null
      and lower(u.email)=lower(i.invitedemail)
    join public.divvy_members issuer on issuer.user_id=i.invitedbyuserid
      and issuer.divvy_id=i.divvyid and issuer.role in ('admin','owner')
    where i.id=p_token and i.status='pending' and i.expiresat>now()
$$;
revoke all on function public.divvy_invite_name(uuid) from public,anon;
grant execute on function public.divvy_invite_name(uuid) to authenticated;
commit;
