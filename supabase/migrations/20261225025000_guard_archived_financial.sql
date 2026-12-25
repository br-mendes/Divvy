-- Archived groups retain financial history without permitting new writes.
-- Reuse departure serialization and its actor/participant checks. The parent
-- is read after acquiring its lock, with the required current snapshot.
begin;
set local lock_timeout = '5s';

create function divvy_departure_private.lock_open_group(p_group uuid,p_code text default 'P0001') returns void
language plpgsql volatile security definer set search_path='' set row_security=off as $$
begin
 perform divvy_departure_private.lock_group(p_group);
 if not exists(select 1 from public.divvies where id=p_group and not coalesce(isarchived,false))
 then raise exception using errcode=p_code,message='Group archived'; end if;
end;
$$;
revoke all on function divvy_departure_private.lock_open_group(uuid,text) from public,anon,authenticated,service_role;

create or replace function divvy_departure_private.guard_expense() returns trigger
language plpgsql volatile security definer set search_path='' set row_security=off as $$
begin
 if tg_op<>'INSERT' then
   perform divvy_departure_private.lock_open_group(old.divvyid);
   -- Period close/reopen may change the lock flag only, not money,
   -- participants, dates or descriptive history.
   if tg_op='UPDATE' and (to_jsonb(old)-'locked'-'updatedat')=(to_jsonb(new)-'locked'-'updatedat')
       and old.locked is distinct from new.locked then
     perform divvy_departure_private.active_refs(old.divvyid,array[]::uuid[]);
     if auth.uid() is not null and not exists(select 1 from public.divvy_members m where
        m.divvy_id=old.divvyid and m.user_id=auth.uid() and m.role in ('owner','admin'))
     then raise exception using errcode='42501',message='Group administrator required'; end if;
     return new;
   end if;
   perform divvy_departure_private.active_refs(old.divvyid,array[old.paidbyuserid]||
     array(select participantuserid from public.expensesplits where expenseid=old.id));
 end if;
 if tg_op='DELETE' then return old; end if;
 if tg_op='UPDATE' and (old.id,old.divvyid) is distinct from (new.id,new.divvyid) then
   raise exception using errcode='42501',message='Expense identity is immutable';
 end if;
 perform divvy_departure_private.lock_open_group(new.divvyid);
 perform divvy_departure_private.active_refs(new.divvyid,array[new.paidbyuserid]);
 return new;
end;
$$;

create or replace function divvy_departure_private.guard_split() returns trigger
language plpgsql volatile security definer set search_path='' set row_security=off as $$
declare eid uuid; e record; participant uuid;
begin
 if tg_op='UPDATE' and old.expenseid is distinct from new.expenseid then
   raise exception using errcode='42501',message='Expense identity is immutable';
 end if;
 if tg_op='INSERT' then eid:=new.expenseid; participant:=new.participantuserid;
 else eid:=old.expenseid; participant:=old.participantuserid; end if;
 select divvyid,paidbyuserid into e from public.expenses where id=eid;
 if not found then
   -- ON DELETE CASCADE runs after the guarded parent delete (which checked
   -- every old participant). A direct orphan mutation is still rejected.
   if tg_op='DELETE' and pg_trigger_depth()>1 then return old; end if;
   raise exception using errcode='42501',message='Expense unavailable';
 end if;
 perform divvy_departure_private.lock_open_group(e.divvyid);
 perform divvy_departure_private.active_refs(e.divvyid,array[e.paidbyuserid,participant]||
   array(select participantuserid from public.expensesplits where expenseid=eid));
 if tg_op='DELETE' then return old; end if;
 perform divvy_departure_private.active_refs(e.divvyid,array[new.participantuserid]);
 return new;
end;
$$;

-- This guard runs before recurrence eligibility, including its pause/no-op
-- early return. Open nonfixed groups may still pause an existing schedule.
create or replace function divvy_departure_private.guard_schedule() returns trigger
language plpgsql volatile security definer set search_path='' set row_security=off as $$
begin
 if tg_op<>'INSERT' then
   perform divvy_departure_private.lock_open_group(old.group_id,'42501');
   perform divvy_departure_private.active_refs(old.group_id,array[old.owner_id]||old.participant_ids);
 end if;
 if tg_op='DELETE' then return old; end if;
 if tg_op='UPDATE' and old.group_id is distinct from new.group_id then
   raise exception using errcode='42501',message='Schedule group is immutable';
 end if;
 perform divvy_departure_private.lock_open_group(new.group_id,'42501');
 perform divvy_departure_private.active_refs(new.group_id,array[new.owner_id]||new.participant_ids);
 return new;
end;
$$;

create or replace function divvy_departure_private.guard_period() returns trigger
language plpgsql volatile security definer set search_path='' set row_security=off as $$
declare gid uuid;
begin
 if tg_op='UPDATE' and old.divvyid is distinct from new.divvyid then
   raise exception using errcode='42501',message='Period group is immutable';
 end if;
 if tg_op='DELETE' then gid:=old.divvyid; else gid:=new.divvyid; end if;
 perform divvy_departure_private.lock_open_group(gid);
 if auth.uid() is not null and not exists(select 1 from public.divvy_members m where
    m.divvy_id=gid and m.user_id=auth.uid() and m.role in ('owner','admin'))
 then raise exception using errcode='42501',message='Group administrator required'; end if;
 if tg_op='DELETE' then return old; end if;
 return new;
end;
$$;

commit;
