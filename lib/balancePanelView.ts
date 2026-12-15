export type BalanceSort = 'original' | 'amount' | 'name';

const names = new Intl.Collator('pt-BR', { sensitivity: 'base', numeric: true });

export function orderBalanceRows<T extends { full_name: string; net_balance: number }>(
  rows: readonly T[], sort: BalanceSort,
): readonly T[] {
  if (sort === 'original') return rows;
  return [...rows].sort((a, b) => (
    sort === 'amount' ? Math.abs(b.net_balance) - Math.abs(a.net_balance) : 0
  ) || names.compare(a.full_name, b.full_name));
}

export function unfilteredBalanceQuery(query: string): string {
  const params = new URLSearchParams(query);
  params.delete('from');
  params.delete('to');
  params.set('tab', 'balances');
  return `?${params}`;
}
