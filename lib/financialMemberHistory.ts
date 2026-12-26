// Calculation identities only. Never use this union for membership authorization,
// recipient selection, recurrence participants, invites or other new writes.
export function financialMemberIds(active: readonly string[], former: readonly string[]): string[] | null {
  const valid = (ids: readonly string[]) => ids.every(id => typeof id === 'string' && !!id.trim() && id === id.trim())
    && new Set(ids).size === ids.length;
  if (!valid(active) || !valid(former)) return null;
  return [...new Set([...active, ...former])];
}

export function isHistoricalSettlement(
  transfers: readonly {fromUserId:string;toUserId:string}[],
  activeIds: ReadonlySet<string>,
): boolean {
  return transfers.some(row => !activeIds.has(row.fromUserId) || !activeIds.has(row.toUserId));
}
