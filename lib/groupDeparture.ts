type Scope = { divvyId: string; userId: string };
type Check = { state: 'eligible' | 'blocked' | 'left'; reason?: 'owner' | 'financial' };

async function scopedReceipt(response: Response, scope: Scope) {
  if (response.status !== 200) return null;
  const body = await response.json().catch(() => null);
  if (body?.ok !== true || typeof body.divvyId !== 'string' ||
      typeof body.userId !== 'string' ||
      body.divvyId.toLowerCase() !== scope.divvyId.toLowerCase() ||
      body.userId.toLowerCase() !== scope.userId.toLowerCase()) return null;
  return body;
}

export async function readDepartureStatus(response: Response, scope: Scope): Promise<Check | null> {
  const body = await scopedReceipt(response, scope);
  if (body && (body.state === 'eligible' || body.state === 'blocked' || body.state === 'left')) {
    if (body.reason !== undefined && (body.state !== 'blocked' ||
      (body.reason !== 'owner' && body.reason !== 'financial'))) return null;
    return { state: body.state, reason: body.reason };
  }
  return null;
}

export async function readDepartureReceipt(response: Response, scope: Scope): Promise<boolean> {
  const body = await scopedReceipt(response, scope);
  return body?.action === 'left';
}

export function departureRole(group: Record<string, unknown>, members: ReadonlyArray<{userid: string; role: string}>, userId: string) {
  const own = members.filter(member => typeof member?.userid === 'string' &&
    member.userid.toLowerCase() === userId.toLowerCase());
  if (!userId || own.length !== 1) return 'unknown';
  const role = own[0].role;
  const owner = [group.creatorid, group.owner_id].some(id => typeof id === 'string' && id.toLowerCase() === userId.toLowerCase());
  return owner || role === 'owner' ? 'owner' : (role === 'member' || role === 'admin') ? 'member' : 'blocked';
}
