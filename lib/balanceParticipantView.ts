const searchValue = (value: string) =>
  value.normalize('NFD').replace(/\p{M}+/gu, '').toLowerCase();

export function searchBalanceParticipants<T extends { full_name: string; email: string }>(members: T[], query: string): T[] {
  const terms = searchValue(query).trim().split(/\s+/).filter(Boolean);
  if (!terms.length) return members;
  return members.filter(member => {
    const searchable = searchValue(member.full_name + ' ' + member.email);
    return terms.every(term => searchable.includes(term));
  });
}

export function countBalanceKinds(members: Array<{ net_balance: number }>) {
  const counts = { credit: 0, debit: 0, zero: 0 };
  for (const { net_balance } of members) counts[net_balance > 0 ? 'credit' : net_balance < 0 ? 'debit' : 'zero']++;
  return counts;
}
