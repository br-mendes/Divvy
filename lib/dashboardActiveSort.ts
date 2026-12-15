export type DashboardSortOrder = 'newest' | 'name';

const byName = new Intl.Collator('pt-BR', { sensitivity: 'base', numeric: true });

export function sortActiveDashboardGroups<T extends { name: string }>(rows: T[], order: DashboardSortOrder): T[] {
  // The group list already arrives newest-first. Stable name sorting preserves that order for ties.
  return order === 'name' ? [...rows].sort((a, b) => byName.compare(a.name.trim(), b.name.trim())) : rows;
}
