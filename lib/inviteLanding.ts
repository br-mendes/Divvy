const object = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === 'object' && !Array.isArray(v);
const uuid = (v: unknown): v is string =>
  typeof v === 'string' && v.length === 36 && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(v);

export function readInviteLanding(body: unknown, token: string): {name:string;group:string}|null {
  if (!object(body) || body.ok !== true || !object(body.invite) || body.invite.valid !== true ||
      !uuid(token) || body.invite.token !== token.toLowerCase() || !object(body.invite.divvy) ||
      !uuid(body.invite.divvy.id) || typeof body.invite.divvy.name !== 'string' || !body.invite.divvy.name.trim()) return null;
  return {name:body.invite.divvy.name.trim(),group:body.invite.divvy.id.toLowerCase()};
}

export function acceptedInviteGroup(body: unknown, token: string, group: string): string | null {
  if (!object(body) || body.ok !== true || !uuid(token) || body.token !== token.toLowerCase() ||
      !uuid(group) || !uuid(body.divvyId) || body.divvyId.toLowerCase() !== group.toLowerCase()) return null;
  return group.toLowerCase();
}
