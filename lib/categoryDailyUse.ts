import { searchGroups } from './groupSearch';
import type { CategoryVisibility } from './categoryPanelView';

export const categoryPresetColors = [
  { label: 'Cinza', hex: '#64748b' },
  { label: 'Azul', hex: '#2563eb' },
  { label: 'Verde', hex: '#15803d' },
  { label: 'Amarelo', hex: '#ca8a04' },
  { label: 'Vermelho', hex: '#b91c1c' },
  { label: 'Roxo', hex: '#7e22ce' },
] as const;

export function hiddenCategoryResults(visibility: CategoryVisibility, active: number, archived: number) {
  if (visibility === 'active' && archived > 0) return { count: archived, visibility: 'archived' } as const;
  if (visibility === 'archived' && active > 0) return { count: active, visibility: 'active' } as const;
  return null;
}

export function categoryRevealFilters(name: string, query: string, visibility: CategoryVisibility) {
  return {
    query: searchGroups([{name}], query).length ? query : '',
    visibility: visibility === 'archived' ? 'active' : visibility,
  };
}

export function createdCategoryId(result: Record<string, unknown>, groupId: string, name: string) {
  const row = result.category;
  const group = row && typeof row === 'object' ? ('divvyid' in row ? row.divvyid : 'divvy_id' in row ? row.divvy_id : null) : null;
  return !!row && typeof row === 'object' && 'id' in row && typeof row.id === 'string' && !!row.id.trim()
    && typeof group === 'string' && group.toLowerCase() === groupId.toLowerCase()
    && 'name' in row && row.name === name && 'isarchived' in row && row.isarchived === false ? row.id : null;
}
