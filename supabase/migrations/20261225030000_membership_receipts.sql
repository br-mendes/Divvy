begin;

-- Legacy rows have no verified provenance. Do not backfill (or let an
-- authenticated update promote a legacy request to a purported receipt).
alter table public.divvy_requests add column receipt_verified boolean not null default false;

-- Keep unverified legacy requests visible to administrators, never to an
-- ordinary member. The restrictive policy also covers older broad policies.
create policy divvy_requests_own_pending_receipt on public.divvy_requests
  for select to authenticated using (
    public.divvy_in_group(divvyid) and requested_by=auth.uid()
    and type='remove_member' and status='pending' and receipt_verified
  );
create policy divvy_requests_receipt_scope on public.divvy_requests as restrictive
  for select to authenticated using (
    public.is_divvy_admin_or_creator(divvyid) or (
      public.divvy_in_group(divvyid) and requested_by=auth.uid()
      and type='remove_member' and status='pending' and receipt_verified
    )
  );
create policy divvy_requests_receipt_insert_scope on public.divvy_requests as restrictive
  for insert to authenticated with check (
    public.divvy_in_group(divvyid) and requested_by=auth.uid()
    and type='remove_member' and status='pending' and receipt_verified
  );
create policy divvy_requests_no_direct_delete on public.divvy_requests as restrictive
  for delete to authenticated using(false);

-- Only authenticated, caller-bound, current-member inserts can create a
-- receipt. The existing departure_guard_request trigger serializes the parent
-- and checks both subject and target membership before this trigger executes.
-- No backfill, and no legacy duplicate cleanup. A legacy unverified row does
-- not establish a valid receipt, even if it has the same apparent tuple.
create function divvy_departure_private.verify_removal_receipt() returns trigger
language plpgsql set search_path='' as $$
declare actor uuid:=auth.uid();
begin
  if tg_op='INSERT' then
    new.receipt_verified:=false;
    if actor is not null then
      if not public.divvy_in_group(new.divvyid)
        or new.requested_by is distinct from actor
        or new.target_userid=actor
        or new.type is distinct from 'remove_member'
        or new.status is distinct from 'pending'
        or new.decided_by is not null or new.decidedat is not null
        or new.note is not null
      then raise exception using errcode='42501',message='Invalid removal request receipt'; end if;
      new.createdat:=now();
      new.updatedat:=now();
      new.receipt_verified:=true;
    end if;
    return new;
  end if;
  if new.receipt_verified is distinct from old.receipt_verified
    or (old.receipt_verified and (new.id is distinct from old.id
      or new.divvyid is distinct from old.divvyid
      or new.type is distinct from old.type
      or new.requested_by is distinct from old.requested_by
      or new.target_userid is distinct from old.target_userid
      or new.reason is distinct from old.reason
      or new.createdat is distinct from old.createdat)) then
    raise exception using errcode='42501',message='Request receipt provenance is immutable';
  end if;
  if actor is not null then
    -- Supported decision is rejection only; no direct approval or mutation
    -- of historical identities, even for administrators or old broad ACLs.
    if not public.is_divvy_admin_or_creator(old.divvyid)
      or old.type is distinct from 'remove_member'
      or old.status is distinct from 'pending'
      or new.status is distinct from 'rejected'
      or new.decided_by is distinct from actor
      or new.decidedat is null
      or new.id is distinct from old.id
      or new.divvyid is distinct from old.divvyid
      or new.type is distinct from old.type
      or new.requested_by is distinct from old.requested_by
      or new.target_userid is distinct from old.target_userid
      or new.reason is distinct from old.reason
      or new.createdat is distinct from old.createdat
    then raise exception using errcode='42501',message='Invalid removal request decision'; end if;
  end if;
  return new;
end;
$$;
revoke all on function divvy_departure_private.verify_removal_receipt()
  from public,anon,authenticated,service_role;
create trigger removal_receipt_provenance before insert or update on public.divvy_requests
  for each row execute function divvy_departure_private.verify_removal_receipt();

-- New verified pending requests are unique for the exact group, requester and
-- target. The partial index deliberately does not establish provenance for
-- duplicate or forged historical rows.
create unique index divvy_requests_pending_removal_once on public.divvy_requests
  (divvyid,requested_by,target_userid)
  where type='remove_member' and status='pending' and receipt_verified;

commit;
