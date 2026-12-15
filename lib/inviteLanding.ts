const object = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === 'object' && !Array.isArray(v);

export function inviteLandingName(body: unknown): string | null {
  if (!object(body) || body.ok !== true || !object(body.invite) || body.invite.valid !== true ||
      !object(body.invite.divvy) || typeof body.invite.divvy.name !== 'string') return null;
  return body.invite.divvy.name.trim() || null;
}

export function acceptedInviteGroup(body: unknown): string | null {
  if (!object(body) || body.ok !== true || typeof body.divvyId !== 'string') return null;
  return body.divvyId.length === 36 && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(body.divvyId)
    ? body.divvyId : null;
}
