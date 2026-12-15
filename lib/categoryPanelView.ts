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
