begin;

-- Narrow receipt wrappers keep the existing issue/redeem behavior and locks.
-- The only additional privileged read matches the old name-preview predicate
-- and exposes the group ID required for explicit review before accepting.
create function public.divvy_invite_preview_receipt(p_token uuid) returns jsonb
language sql stable security definer set search_path='' set timezone='UTC' as $$
  select jsonb_build_object('token',i.id,'userId',u.id,'divvyId',d.id,'name',d.name)
  from public.divvyinvites i
    join public.divvies d on d.id=i.divvyid
    join auth.users u on u.id=auth.uid() and u.email_confirmed_at is not null
      and lower(u.email)=lower(i.invitedemail)
    join public.divvy_members issuer on issuer.user_id=i.invitedbyuserid
      and issuer.divvy_id=i.divvyid and issuer.role in ('admin','owner')
  where i.id=p_token and i.status='pending' and i.expiresat>now()
$$;

create function public.divvy_issue_invite_receipt(p_group uuid,p_email text) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare token uuid; actor uuid:=auth.uid(); recipient text:=lower(trim(p_email));
begin
  token:=public.divvy_invite(p_group,recipient);
  if token is null then raise exception using errcode='P1521',message='Invitation receipt unavailable'; end if;
  return jsonb_build_object('token',token,'userId',actor,'divvyId',p_group,'email',recipient);
end $$;

create function public.divvy_redeem_invite_receipt(p_token uuid,p_group uuid default null) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare actor uuid:=auth.uid(); accepted_group uuid;
begin
  accepted_group:=public.divvy_redeem(p_token);
  -- Raise in the same transaction: even if the old RPC inserted membership
  -- or marked the invite consumed, a mismatching reviewed group rolls back.
  if accepted_group is null then raise exception using errcode='P1521',message='Invitation receipt unavailable'; end if;
  if p_group is not null and accepted_group<>p_group then
    raise exception using errcode='P1520',message='Reviewed group does not match invitation';
  end if;
  return jsonb_build_object('token',p_token,'userId',actor,'divvyId',accepted_group);
end $$;

revoke all on function public.divvy_invite_preview_receipt(uuid), public.divvy_issue_invite_receipt(uuid,text),
  public.divvy_redeem_invite_receipt(uuid,uuid) from public,anon;
grant execute on function public.divvy_invite_preview_receipt(uuid), public.divvy_issue_invite_receipt(uuid,text),
  public.divvy_redeem_invite_receipt(uuid,uuid) to authenticated;
commit;
