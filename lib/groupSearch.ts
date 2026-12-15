function fold(value: string) {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('pt-BR');
}

export function searchGroups<T extends {name: string; description?: string | null}>(groups: T[], query: string): T[] {
  const terms = fold(query).trim().split(/\s+/).filter(Boolean);
  if (!terms.length) return groups;
  return groups.filter(group => {
    const haystack = fold(group.name + ' ' + (group.description ?? ''));
    return terms.every(term => haystack.includes(term));
  });
}

export type GroupStatus = 'all' | 'active' | 'archived';

export function filterGroupStatus<T extends { isarchived?: boolean | null }>(groups: T[], status: GroupStatus): T[] {
  return status === 'all' ? groups : groups.filter(group => (group.isarchived === true) === (status === 'archived'));
}
