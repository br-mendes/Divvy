-- Ordinary self-departure only. Canonical membership is authorization;
-- retained identities are evidence for existing financial records, never access.
begin;
set local lock_timeout = '5s';
-- Do not silently cascade historical financial rows or infer the meaning of
-- retired ledgers. Reconcile these unexpected schema variants before rollout.
do $$
begin
 if exists(select 1 from pg_constraint where contype='f'
   and confrelid in ('public.divvy_members'::regclass,'public.divvymembers'::regclass)
   and confdeltype in ('c','n','d')) then
   raise exception 'Review destructive foreign key to membership before departure rollout';
 end if;
 if to_regclass('public.recurring_expenses') is not null or
    to_regclass('public.settlement_proposals') is not null or
    to_regclass('public.settlement_transactions') is not null or
    to_regclass('public.user_balances') is not null then
   raise exception 'Review or retire legacy financial tables before departure rollout';
 end if;
 if to_regclass('public.requests') is not null then
   raise exception 'Review legacy request relation before departure rollout';
 end if;
 if exists(select 1 from pg_class where oid in ('public.expense_attachments'::regclass,
    'public.divvy_expense_schedules'::regclass,'public.divvy_settlement_payments'::regclass,
    to_regclass('public.expense_categories')) and not relrowsecurity) then
   raise exception 'Expected existing financial RLS before departure rollout';
 end if;
 if not exists(select 1 from pg_attribute where attrelid='public.expense_attachments'::regclass
    and attname in ('divvyid','divvy_id') and atttypid='uuid'::regtype and not attisdropped)
 or not exists(select 1 from pg_attribute where attrelid='public.expense_attachments'::regclass
    and attname in ('expenseid','expense_id') and atttypid='uuid'::regtype and not attisdropped)
 or (to_regclass('public.expense_categories') is not null and not exists(select 1 from pg_attribute
    where attrelid=to_regclass('public.expense_categories') and attname in ('divvyid','divvy_id')
      and atttypid='uuid'::regtype and not attisdropped))
 then raise exception 'Review financial metadata scope columns before departure rollout'; end if;
end;
$$;
create schema divvy_departure_private;
revoke all on schema divvy_departure_private from public, anon, authenticated, service_role;

create table public.divvy_member_history (
  divvy_id uuid not null references public.divvies(id),
  user_id uuid not null,
  left_at timestamptz not null default clock_timestamp(),
  primary key(divvy_id,user_id)
);
alter table public.divvy_member_history enable row level security;
revoke all on public.divvy_member_history from public,anon,authenticated,service_role;
grant select on public.divvy_member_history to authenticated;
create policy departure_history_current_members on public.divvy_member_history
 for select to authenticated using(public.divvy_in_group(divvy_id));

-- Internal only: existing financial references may point to either identity.
create view divvy_departure_private.financial_identities as
 select divvy_id,user_id from public.divvy_members
 union
 select divvy_id,user_id from public.divvy_member_history;

create function divvy_departure_private.require_current_snapshot() returns void
language plpgsql set search_path='' as $$
begin
 if current_setting('transaction_isolation') <> 'read committed' then
   raise exception using errcode='55000', message='Current snapshot required';
 end if;
end;
$$;

-- Writers lock the same parent; departure takes an exclusive parent lock.
-- NOWAIT prevents a writer holding a child row from deadlocking departure.
create function divvy_departure_private.lock_group(p_group uuid, p_departure boolean default false) returns void
language plpgsql volatile security definer set search_path='' set row_security=off as $$
begin
 perform divvy_departure_private.require_current_snapshot();
 if p_departure then
   perform 1 from public.divvies where id=p_group for update nowait;
 else
   perform 1 from public.divvies where id=p_group for share nowait;
 end if;
 if not found then raise exception using errcode='42501',message='Group unavailable'; end if;
end;
$$;

create function divvy_departure_private.active_refs(p_group uuid, p_members uuid[]) returns void
language plpgsql volatile security definer set search_path='' set row_security=off as $$
begin
 if exists(select 1 from unnest(p_members) p(user_id)
   where not exists(select 1 from public.divvy_members m where m.divvy_id=p_group and m.user_id=p.user_id))
   or (auth.uid() is not null and not exists(select 1 from public.divvy_members
       where divvy_id=p_group and user_id=auth.uid()))
 then raise exception using errcode='42501',message='Active membership required'; end if;
end;
$$;

-- Validate all group source rows before trusting the actor's exact cents.
-- Only confirmed canonical transfers change balance, pending records block
-- departure even if the booked balance is zero. Unreconciled legacy references
-- fail closed rather than being silently interpreted as a zero.
create function divvy_departure_private.financial_blocked(p_group uuid,p_user uuid) returns boolean
language plpgsql stable security definer set search_path='' set row_security=off as $$
declare blocked boolean;
begin
 if exists(
   select 1 from public.expenses e
   left join lateral (
     select count(*) n,count(distinct s.participantuserid) distinct_n,sum(s.amountowed::numeric) total,
       bool_or(s.amountowed is null or s.amountowed::text in ('NaN','Infinity','-Infinity')
         or s.amountowed::numeric<0 or s.amountowed::numeric<>trunc(s.amountowed::numeric,2)
         or not exists(select 1 from divvy_departure_private.financial_identities m
           where m.divvy_id=p_group and m.user_id=s.participantuserid)) invalid
     from public.expensesplits s where s.expenseid=e.id
   ) split on true where e.divvyid=p_group and (
     e.currency is distinct from 'BRL' or e.amount is null or e.amount::text in ('NaN','Infinity','-Infinity')
     or e.amount::numeric<=0 or e.amount::numeric<>trunc(e.amount::numeric,2)
     or e.amount::numeric*100>9007199254740991 or split.n=0 or split.n<>split.distinct_n
     or split.invalid is true or split.total is distinct from e.amount::numeric
     or not exists(select 1 from divvy_departure_private.financial_identities m
       where m.divvy_id=p_group and m.user_id=e.paidbyuserid)
   )
 ) or exists(select 1 from public.divvy_settlement_payments p
   where p.group_id=p_group and (
     (p.status='pending' and p_user in (p.from_user_id,p.to_user_id)) or
     (p.status='confirmed' and (p.amount_cents<=0 or p.from_user_id=p.to_user_id
       or p.decided_by is distinct from p.to_user_id or p.decided_at is null
       or not exists(select 1 from divvy_departure_private.financial_identities m
         where m.divvy_id=p_group and m.user_id=p.from_user_id)
       or not exists(select 1 from divvy_departure_private.financial_identities m
         where m.divvy_id=p_group and m.user_id=p.to_user_id)))
   )
 ) or exists(select 1 from public.divvy_expense_schedules s where s.group_id=p_group and s.active
   and (s.owner_id=p_user or p_user=any(s.participant_ids)))
 or exists(select 1 from public.divvy_requests r where r.divvyid=p_group and r.status='pending'
   and p_user in (r.target_userid,r.requested_by))
 then return true; end if;
 if to_regclass('public.payments') is not null then
   execute 'select exists(select 1 from public.payments where divvyid=$1 and $2 in (from_userid,to_userid))'
     into blocked using p_group,p_user;
   if blocked then return true; end if;
 end if;
 if to_regclass('public.transactions') is not null then
   execute 'select exists(select 1 from public.transactions where divvyid=$1 and $2 in (fromuserid,touserid))'
     into blocked using p_group,p_user;
   if blocked then return true; end if;
 end if;
 return (
   select coalesce(sum(cents),0)<>0 from (
     select e.amount::numeric*100 cents from public.expenses e where e.divvyid=p_group and e.paidbyuserid=p_user
     union all select -s.amountowed::numeric*100 from public.expensesplits s join public.expenses e on e.id=s.expenseid
       where e.divvyid=p_group and s.participantuserid=p_user
     union all select p.amount_cents::numeric from public.divvy_settlement_payments p
       where p.group_id=p_group and p.status='confirmed' and p.from_user_id=p_user
     union all select -p.amount_cents::numeric from public.divvy_settlement_payments p
       where p.group_id=p_group and p.status='confirmed' and p.to_user_id=p_user
   ) entries
 );
end;
$$;

-- Advisory reconciliation/status for the authenticated actor. No access to
-- another person's departure state; a former member receives only own receipt.
create function public.divvy_leave_group_status(p_divvy_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' set row_security=off as $$
declare actor uuid:=auth.uid(); member_role text; result jsonb;
begin
 if actor is null or p_divvy_id is null then raise exception using errcode='42501',message='Membership required'; end if;
 result:=jsonb_build_object('divvyId',p_divvy_id,'userId',actor);
 select m.role into member_role from public.divvy_members m where m.divvy_id=p_divvy_id and m.user_id=actor;
 if not found then
   if exists(select 1 from public.divvy_member_history h where h.divvy_id=p_divvy_id and h.user_id=actor) then
     return result||jsonb_build_object('state','left');
   end if;
   raise exception using errcode='42501',message='Membership required';
 end if;
 if member_role not in ('member','admin') or exists(select 1 from public.divvies where id=p_divvy_id and creatorid=actor) then
   return result||jsonb_build_object('state','blocked','reason','owner');
 end if;
 if divvy_departure_private.financial_blocked(p_divvy_id,actor) then
   return result||jsonb_build_object('state','blocked','reason','financial');
 end if;
 return result||jsonb_build_object('state','eligible');
end;
$$;

-- All canonical membership mutations serialize with departure, including
-- invitation redemption. Direct deletion is revoked; a trigger protects any
-- old privileged removal path rather than letting it bypass settlement.
create function divvy_departure_private.guard_membership() returns trigger
language plpgsql volatile security definer set search_path='' set row_security=off as $$
begin
 if tg_op='DELETE' then
   perform divvy_departure_private.lock_group(old.divvy_id,true);
   if auth.uid() is distinct from old.user_id then
     raise exception using errcode='42501',message='Only self-departure is supported';
   end if;
   if old.role not in ('member','admin') or exists(select 1 from public.divvies where id=old.divvy_id and creatorid=old.user_id) then
     raise exception using errcode='P1510',message='Owner or unknown role cannot use self-departure';
   end if;
   if divvy_departure_private.financial_blocked(old.divvy_id,old.user_id) then
     raise exception using errcode='P1511',message='Financial obligations or invalid history';
   end if;
   insert into public.divvy_member_history(divvy_id,user_id) values(old.divvy_id,old.user_id)
     on conflict(divvy_id,user_id) do nothing;
   return old;
 end if;
 if tg_op='UPDATE' and (old.divvy_id,old.user_id) is distinct from (new.divvy_id,new.user_id) then
   raise exception using errcode='42501',message='Membership identity is immutable';
 end if;
 perform divvy_departure_private.lock_group(new.divvy_id,false);
 return new;
end;
$$;
create trigger departure_guard_membership before insert or update or delete on public.divvy_members
for each row execute function divvy_departure_private.guard_membership();
revoke delete,truncate on public.divvy_members from public,anon,authenticated;

create function public.divvy_leave_group(p_divvy_id uuid) returns jsonb
language plpgsql volatile security definer set search_path='' set row_security=off as $$
declare actor uuid:=auth.uid(); removed uuid;
begin
 if actor is null or p_divvy_id is null or not exists(select 1 from public.divvy_members
   where divvy_id=p_divvy_id and user_id=actor) then
   raise exception using errcode='42501',message='Membership required';
 end if;
 perform divvy_departure_private.lock_group(p_divvy_id,true);
 delete from public.divvy_members where divvy_id=p_divvy_id and user_id=actor returning user_id into removed;
 if removed is distinct from actor then raise exception using errcode='42501',message='Membership required'; end if;
 return jsonb_build_object('divvyId',p_divvy_id,'userId',actor,'departed',true);
end;
$$;
revoke all on function public.divvy_leave_group(uuid),public.divvy_leave_group_status(uuid) from public,anon,authenticated,service_role;
grant execute on function public.divvy_leave_group(uuid),public.divvy_leave_group_status(uuid) to authenticated;

-- Expense and split guards check the OLD financial participants on mutation
-- and the NEW participants on creation. A settled former member's historical
-- ledger cannot be reopened by editing another participant's expense.
create function divvy_departure_private.guard_expense() returns trigger
language plpgsql volatile security definer set search_path='' set row_security=off as $$
begin
 if tg_op<>'INSERT' then
   perform divvy_departure_private.lock_group(old.divvyid);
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
 perform divvy_departure_private.lock_group(new.divvyid);
 perform divvy_departure_private.active_refs(new.divvyid,array[new.paidbyuserid]);
 return new;
end;
$$;
create trigger departure_guard_expense before insert or update or delete on public.expenses
for each row execute function divvy_departure_private.guard_expense();

create function divvy_departure_private.guard_split() returns trigger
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
 perform divvy_departure_private.lock_group(e.divvyid);
 perform divvy_departure_private.active_refs(e.divvyid,array[e.paidbyuserid,participant]||
   array(select participantuserid from public.expensesplits where expenseid=eid));
 if tg_op='DELETE' then return old; end if;
 perform divvy_departure_private.active_refs(e.divvyid,array[new.participantuserid]);
 return new;
end;
$$;
create trigger departure_guard_split before insert or update or delete on public.expensesplits
for each row execute function divvy_departure_private.guard_split();

create function divvy_departure_private.guard_payment() returns trigger
language plpgsql volatile security definer set search_path='' set row_security=off as $$
begin
 if tg_op<>'INSERT' then
   perform divvy_departure_private.lock_group(old.group_id);
   perform divvy_departure_private.active_refs(old.group_id,array[old.from_user_id,old.to_user_id]);
 end if;
 if tg_op='DELETE' then return old; end if;
 if tg_op='UPDATE' and old.group_id is distinct from new.group_id then
   raise exception using errcode='42501',message='Payment group is immutable';
 end if;
 perform divvy_departure_private.lock_group(new.group_id);
 perform divvy_departure_private.active_refs(new.group_id,array[new.from_user_id,new.to_user_id]);
 return new;
end;
$$;
create trigger departure_guard_payment before insert or update or delete on public.divvy_settlement_payments
for each row execute function divvy_departure_private.guard_payment();

create function divvy_departure_private.guard_schedule() returns trigger
language plpgsql volatile security definer set search_path='' set row_security=off as $$
begin
 if tg_op<>'INSERT' then
   perform divvy_departure_private.lock_group(old.group_id);
   perform divvy_departure_private.active_refs(old.group_id,array[old.owner_id]||old.participant_ids);
 end if;
 if tg_op='DELETE' then return old; end if;
 if tg_op='UPDATE' and old.group_id is distinct from new.group_id then
   raise exception using errcode='42501',message='Schedule group is immutable';
 end if;
 perform divvy_departure_private.lock_group(new.group_id);
 perform divvy_departure_private.active_refs(new.group_id,array[new.owner_id]||new.participant_ids);
 return new;
end;
$$;
create trigger departure_guard_schedule before insert or update or delete on public.divvy_expense_schedules
for each row execute function divvy_departure_private.guard_schedule();

-- Empty-period operations must serialize too, including old privileged
-- operations that do not touch an expense. The supported RPC retains its
-- existing locking and validation.
create function divvy_departure_private.guard_period() returns trigger
language plpgsql volatile security definer set search_path='' set row_security=off as $$
declare gid uuid;
begin
 if tg_op='UPDATE' and old.divvyid is distinct from new.divvyid then
   raise exception using errcode='42501',message='Period group is immutable';
 end if;
 if tg_op='DELETE' then gid:=old.divvyid; else gid:=new.divvyid; end if;
 perform divvy_departure_private.lock_group(gid);
 if auth.uid() is not null and not exists(select 1 from public.divvy_members m where
    m.divvy_id=gid and m.user_id=auth.uid() and m.role in ('owner','admin'))
 then raise exception using errcode='42501',message='Group administrator required'; end if;
 if tg_op='DELETE' then return old; end if;
 return new;
end;
$$;
create trigger departure_guard_period before insert or update or delete on public.divvy_periods
for each row execute function divvy_departure_private.guard_period();

-- Same serialization for pending requests and legacy payment/transaction
-- tables if they still exist. No new use of retired relations.
create function divvy_departure_private.guard_legacy_refs() returns trigger
language plpgsql volatile security definer set search_path='' set row_security=off as $$
declare row_data jsonb; refs uuid[]; gid uuid;
begin
 if tg_op='UPDATE' and to_jsonb(old)->>'divvyid' is distinct from to_jsonb(new)->>'divvyid' then
   raise exception using errcode='42501',message='Group identity is immutable';
 end if;
 if tg_op<>'INSERT' then
   row_data:=to_jsonb(old); gid:=(row_data->>'divvyid')::uuid;
   refs:=array[(row_data->>tg_argv[0])::uuid,(row_data->>tg_argv[1])::uuid];
   perform divvy_departure_private.lock_group(gid);
   perform divvy_departure_private.active_refs(gid,refs);
 end if;
 if tg_op='DELETE' then return old; end if;
 row_data:=to_jsonb(new); gid:=(row_data->>'divvyid')::uuid;
 refs:=array[(row_data->>tg_argv[0])::uuid,(row_data->>tg_argv[1])::uuid];
 perform divvy_departure_private.lock_group(gid);
 perform divvy_departure_private.active_refs(gid,refs);
 return new;
end;
$$;
create trigger departure_guard_request before insert or update or delete on public.divvy_requests
for each row execute function divvy_departure_private.guard_legacy_refs('requested_by','target_userid');
do $$
begin
 if to_regclass('public.payments') is not null then
   execute 'create trigger departure_guard_legacy_payment before insert or update or delete on public.payments
     for each row execute function divvy_departure_private.guard_legacy_refs(''from_userid'',''to_userid'')';
 end if;
 if to_regclass('public.transactions') is not null then
   execute 'create trigger departure_guard_legacy_transaction before insert or update or delete on public.transactions
     for each row execute function divvy_departure_private.guard_legacy_refs(''fromuserid'',''touserid'')';
 end if;
end;
$$;

-- Canonical caller-only membership checks; no old mirror fallback or target oracle.
create or replace function public.is_divvy_member(p_divvy_id uuid,p_user_id uuid default auth.uid()) returns boolean
language sql stable security definer set search_path='' set row_security=off as $$
 select coalesce(p_user_id=auth.uid() and public.divvy_in_group(p_divvy_id),false)
$$;
create or replace function public.is_divvy_admin_or_creator(p_divvy_id uuid,p_user_id uuid default auth.uid()) returns boolean
language sql stable security definer set search_path='' set row_security=off as $$
 select coalesce(p_user_id=auth.uid() and exists(select 1 from public.divvy_members m where
 m.divvy_id=p_divvy_id and m.user_id=auth.uid() and m.role in ('owner','admin')),false)
$$;
revoke all on function public.is_divvy_member(uuid,uuid),public.is_divvy_admin_or_creator(uuid,uuid) from public,anon;
grant execute on function public.is_divvy_member(uuid,uuid),public.is_divvy_admin_or_creator(uuid,uuid) to authenticated;
-- Exact canonical UUID scope, reject disagreeing aliases (not coalesce-and-
-- trust). Pure helpers do not expose membership or private records.
create function public.divvy_departure_scope_id(primary_id text,alternate_id text) returns uuid
language sql immutable set search_path='' as $$
 select case when primary_id is not null and alternate_id is not null and primary_id<>alternate_id
   then null
   when coalesce(primary_id,alternate_id) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
   then coalesce(primary_id,alternate_id)::uuid else null end
$$;
create function public.divvy_departure_attachment_access(row_data jsonb) returns boolean
language sql stable security invoker set search_path='' as $$
 with scope as (
   select public.divvy_departure_scope_id(row_data->>'divvyid',row_data->>'divvy_id') gid,
     public.divvy_departure_scope_id(row_data->>'expenseid',row_data->>'expense_id') eid,
     coalesce(row_data->>'bucket',row_data->>'storage_bucket') bucket,
     coalesce(row_data->>'path',row_data->>'storage_path') path
 )
 select exists(select 1 from scope where public.divvy_in_group(gid)
   and exists(select 1 from public.expenses e where e.divvyid=gid and e.id=eid)
   and (row_data->>'bucket' is null or row_data->>'storage_bucket' is null or row_data->>'bucket'=row_data->>'storage_bucket')
   and (row_data->>'path' is null or row_data->>'storage_path' is null or row_data->>'path'=row_data->>'storage_path')
   and (bucket is distinct from 'expense-attachments' or (split_part(path,'/',1)=gid::text and split_part(path,'/',2)=eid::text)))
$$;
revoke all on function public.divvy_departure_scope_id(text,text),public.divvy_departure_attachment_access(jsonb)
 from public,anon,authenticated,service_role;
grant execute on function public.divvy_departure_scope_id(text,text),public.divvy_departure_attachment_access(jsonb) to authenticated;
-- Narrow existing read policies to canonical active membership. For a table
-- formerly without RLS, preserve reads within the group (not global reads).
-- Keep existing permissive policies in place where RLS already applies.
do $$
declare spec record; rel regclass; was_enabled boolean;
begin
 for spec in select * from (values
   ('divvies','creatorid=auth.uid() or public.divvy_in_group(id)'),
   ('divvy_members','public.divvy_in_group(divvy_id)'),
   ('divvymembers','public.divvy_in_group(divvyid)'),
   ('expenses','public.divvy_in_group(divvyid)'),
   ('expensesplits','exists(select 1 from public.expenses e where e.id=expenseid and public.divvy_in_group(e.divvyid))'),
   ('divvy_requests','public.divvy_in_group(divvyid)'),
   ('divvy_periods','public.divvy_in_group(divvyid)'),
   ('payments','public.divvy_in_group(divvyid)'),
   ('transactions','public.divvy_in_group(divvyid)')
 ) as v(tbl,predicate) loop
   rel:=to_regclass('public.'||spec.tbl);
   if rel is null then continue; end if;
   select relrowsecurity into was_enabled from pg_class where oid=rel;
   execute format('alter table %s enable row level security',rel);
   if not was_enabled then
     execute format('create policy departure_scoped_read on %s for select to authenticated using (%s)',rel,spec.predicate);
   end if;
   execute format('create policy departure_active_read on %s as restrictive for select to authenticated using (%s)',rel,spec.predicate);
   execute format('create policy departure_anon_denied on %s as restrictive for all to anon using(false) with check(false)',rel);
   -- TRUNCATE bypasses row security and row triggers.
   execute format('revoke truncate on %s from public,anon,authenticated',rel);
 end loop;
 -- The older category policy also has an OR created_by access path.
 if to_regclass('public.expense_categories') is not null then
   execute 'create policy departure_category_current_members on public.expense_categories as restrictive
     for all to authenticated using(public.divvy_in_group(public.divvy_departure_scope_id(to_jsonb(expense_categories)->>''divvyid'',to_jsonb(expense_categories)->>''divvy_id'')))
     with check(public.divvy_in_group(public.divvy_departure_scope_id(to_jsonb(expense_categories)->>''divvyid'',to_jsonb(expense_categories)->>''divvy_id'')))';
   execute 'create policy departure_category_anon_denied on public.expense_categories as restrictive for all to anon using(false) with check(false)';
   execute 'revoke truncate on public.expense_categories from public,anon,authenticated';
 end if;
end;
$$;
revoke truncate on public.divvy_settlement_payments,public.divvy_expense_schedules,public.expense_attachments from public,anon,authenticated;
-- Former uploaders cannot use a legacy created_by policy to access metadata.
create policy departure_attachment_current_members on public.expense_attachments as restrictive
for all to authenticated using(public.divvy_departure_attachment_access(to_jsonb(expense_attachments)))
with check(public.divvy_departure_attachment_access(to_jsonb(expense_attachments)));
create policy departure_attachment_anon_denied on public.expense_attachments as restrictive
for all to anon using(false) with check(false);

create or replace function public.divvy_validate_group_closure() returns trigger
language plpgsql volatile security definer set search_path='' set row_security=off as $$
begin
  if current_setting('transaction_isolation') <> 'read committed' then
    raise exception using errcode='55000',message='Closure requires a current snapshot';
  end if;
  lock table public.divvy_members,public.expenses,public.expensesplits in share mode nowait;
  if exists (
    select 1 from public.expenses e
    left join lateral (
      select count(*) as n,count(distinct s.participantuserid) as distinct_n,
             sum(s.amountowed::numeric) as total,
             bool_or(s.amountowed is null or s.amountowed::text in ('NaN','Infinity','-Infinity')
               or s.amountowed::numeric<0 or s.amountowed::numeric<>trunc(s.amountowed::numeric,2)
               or not exists(select 1 from divvy_departure_private.financial_identities m where m.divvy_id=new.id and m.user_id=s.participantuserid)) as invalid
      from public.expensesplits s where s.expenseid=e.id
    ) split on true
    where e.divvyid=new.id and (
      e.currency is distinct from 'BRL' or e.amount is null or e.amount::text in ('NaN','Infinity','-Infinity')
      or e.amount::numeric<=0 or e.amount::numeric<>trunc(e.amount::numeric,2) or e.amount::numeric*100>9007199254740991
      or not exists(select 1 from divvy_departure_private.financial_identities m where m.divvy_id=new.id and m.user_id=e.paidbyuserid)
      or split.n=0 or split.n<>split.distinct_n or split.invalid is true or split.total is distinct from e.amount::numeric
    )
  ) then
    raise exception using errcode='PDC01',message='Inconsistent group expenses or splits';
  end if;
  return new;
end;
$$;

create or replace function public.divvy_validate_settlement_before_closure() returns trigger
language plpgsql volatile security definer set search_path='' set row_security=off as $$
begin
  if current_setting('transaction_isolation') <> 'read committed' then
    raise exception using errcode='55000',message='Closure requires a current snapshot';
  end if;
  lock table public.divvy_members,public.expenses,public.expensesplits,public.divvy_settlement_payments in share mode nowait;

  if exists(select 1 from public.divvy_settlement_payments p where p.group_id=new.id and p.status='pending') then
    raise exception using errcode='PDS01',message='A payment awaits confirmation';
  end if;

  if exists(select 1 from public.divvy_settlement_payments p
    where p.group_id=new.id and p.status='confirmed' and (
      p.amount_cents<=0 or p.from_user_id=p.to_user_id or p.decided_by is distinct from p.to_user_id or p.decided_at is null
      or not exists(select 1 from divvy_departure_private.financial_identities m where m.divvy_id=new.id and m.user_id=p.from_user_id)
      or not exists(select 1 from divvy_departure_private.financial_identities m where m.divvy_id=new.id and m.user_id=p.to_user_id)
    )) then
    raise exception using errcode='PDS03',message='Confirmed payment cannot be reconciled with the group';
  end if;

  -- Group scope on every source. The first trigger has already proved that
  -- split cents match each expense and all participants are group members.
  if exists(
    with expenses as materialized (
      select e.id,e.paidbyuserid,e.amount from public.expenses e where e.divvyid=new.id
    ), payments as materialized (
      select p.from_user_id,p.to_user_id,p.amount_cents from public.divvy_settlement_payments p
      where p.group_id=new.id and p.status='confirmed'
    ), entries as (
      select e.paidbyuserid as member_id, e.amount::numeric*100 as cents from expenses e
      union all select s.participantuserid,-s.amountowed::numeric*100 from public.expensesplits s join expenses e on e.id=s.expenseid
      union all select p.from_user_id,p.amount_cents::numeric from payments p
      union all select p.to_user_id,-p.amount_cents::numeric from payments p
    )
    select 1 from entries group by member_id having sum(cents)<>0
  ) then
    raise exception using errcode='PDS02',message='Nonzero balances remain';
  end if;
  return new;
end;
$$;

create or replace function public.divvy_dashboard_obligations(p_month date)
returns table(group_id uuid, group_name text, booked_debt_cents numeric, projected_cents numeric)
language plpgsql stable security definer set search_path='' set row_security=off as $$
declare actor uuid := auth.uid();
begin
  if actor is null then raise exception using errcode='42501',message='Membership required'; end if;
  if p_month is distinct from date_trunc('month',statement_timestamp() at time zone 'America/Sao_Paulo')::date then
    raise exception using errcode='22023',message='Only the current month may be projected';
  end if;
  return query
    with mine as materialized (
      select g.id, g.name::text from public.divvies g
      where not coalesce(g.isarchived,false) and exists (
        select 1 from public.divvy_members m where m.divvy_id=g.id and m.user_id=actor
      )
    ), expense_rows as materialized (
      select e.id,e.divvyid,e.paidbyuserid,e.amount::numeric as amount,e.currency
      from public.expenses e join mine on mine.id=e.divvyid
    ), splits as (
      select e.divvyid as gid,e.id,
        count(s.expenseid) as n,count(distinct s.participantuserid) as distinct_n,
        sum(s.amountowed::numeric) as split_total,
        sum(s.amountowed::numeric) filter (where s.participantuserid=actor) as actor_share,
        bool_or(s.expenseid is not null and (s.amountowed is null
          or s.amountowed::text in ('NaN','Infinity','-Infinity') or s.amountowed::numeric<0
          or s.amountowed::numeric<>trunc(s.amountowed::numeric,2)
          or not exists(select 1 from divvy_departure_private.financial_identities m where m.divvy_id=e.divvyid and m.user_id=s.participantuserid))) as bad_split
      from expense_rows e left join public.expensesplits s on s.expenseid=e.id
      group by e.divvyid,e.id
    ), expense_totals as (
      select e.divvyid as gid,
        sum(coalesce(s.actor_share,0) - case when e.paidbyuserid=actor then e.amount else 0 end)*100 as actor_net,
        bool_or(e.currency is distinct from 'BRL' or e.amount is null
          or e.amount::text in ('NaN','Infinity','-Infinity') or e.amount<=0 or e.amount<>trunc(e.amount,2)
          or e.amount*100>9007199254740991 or s.n=0 or s.n<>s.distinct_n or s.bad_split
          or s.split_total is distinct from e.amount
          or not exists(select 1 from divvy_departure_private.financial_identities m where m.divvy_id=e.divvyid and m.user_id=e.paidbyuserid)) as invalid
      from expense_rows e join splits s on s.gid=e.divvyid and s.id=e.id group by e.divvyid
    ), payments as (
      select sp.group_id as gid,
        sum(case when sp.to_user_id=actor then sp.amount_cents::numeric
          when sp.from_user_id=actor then -sp.amount_cents::numeric else 0 end) as actor_adjustment,
        bool_or(sp.amount_cents<=0 or sp.from_user_id=sp.to_user_id or not exists(
          select 1 from divvy_departure_private.financial_identities m where m.divvy_id=sp.group_id and m.user_id=sp.from_user_id)
          or not exists(select 1 from divvy_departure_private.financial_identities m where m.divvy_id=sp.group_id and m.user_id=sp.to_user_id)) as invalid
      from public.divvy_settlement_payments sp join mine on mine.id=sp.group_id
      where sp.status='confirmed' group by sp.group_id
    ), projection as (
      select t.group_id,t.cents from public.divvy_personal_monthly_recurrences(p_month) t
    )
    select mine.id, mine.name,
      case when coalesce(e.invalid,false) or coalesce(p.invalid,false) then null
        else trunc(greatest(0,coalesce(e.actor_net,0)+coalesce(p.actor_adjustment,0))) end,
      coalesce(r.cents,0)::numeric
    from mine left join expense_totals e on e.gid=mine.id left join payments p on p.gid=mine.id
    left join projection r on r.group_id=mine.id order by mine.id;
end;
$$;

create or replace function public.divvy_invite(p_group uuid,p_email text) returns uuid
language plpgsql security definer set search_path='' set timezone='UTC' as $$
declare token uuid; recipient text := lower(trim(p_email));
begin
  if auth.uid() is null or not exists(select from public.divvy_members where divvy_id=p_group
      and user_id=auth.uid() and role in ('owner','admin')) then
    raise exception 'Forbidden' using errcode='42501';
  end if;
  perform divvy_departure_private.lock_group(p_group);
  if not exists(select 1 from public.divvy_members where divvy_id=p_group and user_id=auth.uid()
      and role in ('owner','admin')) then raise exception 'Forbidden' using errcode='42501'; end if;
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
  perform divvy_departure_private.lock_group(invitation.divvyid);
  if not exists(select 1 from public.divvy_members where divvy_id=invitation.divvyid
       and user_id=invitation.invitedbyuserid and role in ('owner','admin')) then
    raise exception 'Unavailable invitation' using errcode='42501';
  end if;
  insert into public.divvy_members(divvy_id,user_id,role) values(invitation.divvyid,actor,'member')
    on conflict(divvy_id,user_id) do nothing;
  update public.divvyinvites set status='accepted',acceptedby=actor,acceptedat=now() where id=p_token;
  return invitation.divvyid;
end $$;

revoke all on all functions in schema divvy_departure_private from public,anon,authenticated,service_role;
commit;
