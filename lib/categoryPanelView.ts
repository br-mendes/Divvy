import { searchGroups } from './groupSearch';

export type CategoryVisibility = 'active' | 'archived' | 'all';
type Row = {id: string; name: string; isarchived: boolean};

export function categoryPanelView<T extends Row>(rows: T[], query: string, visibility: CategoryVisibility) {
  const active = rows.filter(row => !row.isarchived);
  const archived = rows.filter(row => row.isarchived);
  const matches = searchGroups(rows, query);
  const activeMatches = matches.filter(row => !row.isarchived);
  const archivedMatches = matches.filter(row => row.isarchived);
  const showActive = visibility !== 'archived';
  const showArchived = visibility !== 'active';
  return {
    active, archived, showActive, showArchived, activeMatches, archivedMatches,
    activePosition: new Map(active.map((row,index) => [row.id,index + 1])),
    shownCount: (showActive ? activeMatches.length : 0) + (showArchived ? archivedMatches.length : 0),
  };
}

export function categoryDeletionUnconfirmed(name: string) {
  return `Não foi possível confirmar a exclusão de “${name}”. Confira na lista recarregada antes de tentar novamente.`;
}

export type CategoryDisplayOrder = 'manual' | 'name-asc' | 'name-desc';
const names = new Intl.Collator('pt-BR', { sensitivity: 'base', numeric: true });

export function categoryDisplayRows<T extends Pick<Row, 'name'>>(rows: T[], order: CategoryDisplayOrder): T[] {
  if (order === 'manual') return rows;
  const direction = order === 'name-desc' ? -1 : 1;
  return [...rows].sort((a, b) => direction * names.compare(a.name, b.name));
}

export function categoryArchiveDestination(
  rows: Row[], receipt: { id: string; archived: boolean } | null, visibility: CategoryVisibility,
) {
  if (!receipt || visibility === 'all') return null;
  const destination = receipt.archived ? 'archived' : 'active';
  return destination !== visibility && rows.some(row => row.id === receipt.id && row.isarchived === receipt.archived)
    ? destination : null;
}
