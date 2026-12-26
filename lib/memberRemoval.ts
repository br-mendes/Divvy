type RemovalReceipt = 'removed' | 'requested';

export async function readMemberRemoval(response: Response, group: string, actor: string, target: string): Promise<RemovalReceipt | null> {
  const data = await response.json().catch(() => null);
  if (!response.ok || data?.ok !== true) return null;
  if (data.action === 'removed') return 'removed';
  const row = data.request;
  if (data.action === 'requested' && typeof row?.id === 'string' &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(row.id) &&
      row.receipt_verified === true && row.type === 'remove_member' && row.status === 'pending' &&
      row.divvyid === group.toLowerCase() && row.requested_by === actor.toLowerCase() &&
      row.target_userid === target.toLowerCase()) return 'requested';
  return null;
}

export async function readVerifiedMemberIds(response: Response, group: string): Promise<ReadonlySet<string> | null> {
  if (!response.ok) return null;
  const data = await response.json().catch(() => null);
  if (data?.ok !== true || typeof data.group?.id !== 'string' || data.group.id.toLowerCase() !== group.toLowerCase() ||
      typeof data.userId !== 'string' || !data.userId.trim() || !Array.isArray(data.members) ||
      !data.members.every((row: { userid?: unknown } | null) => typeof row?.userid === 'string' && row.userid.trim())) return null;
  const memberIds = new Set<string>(data.members.map((row: { userid: string }) => row.userid.toLowerCase()));
  // Group reads can return an empty members array on a backend read failure.
  return memberIds.has(data.userId.toLowerCase()) ? memberIds : null;
}

export async function verifyMemberGone(response: Response, group: string, member: string) {
  const memberIds = await readVerifiedMemberIds(response, group);
  return !!memberIds && !memberIds.has(member.toLowerCase());
}
