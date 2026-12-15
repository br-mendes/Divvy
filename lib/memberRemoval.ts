type RemovalReceipt = 'removed' | 'requested';

export async function readMemberRemoval(response: Response): Promise<RemovalReceipt | null> {
  const data = await response.json().catch(() => null);
  if (!response.ok || data?.ok !== true) return null;
  if (data.action === 'removed') return 'removed';
  if (data.action === 'requested' && typeof data.request?.id === 'string' && data.request.id.trim()) return 'requested';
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
