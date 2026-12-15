export type GroupPickerFilter = 'all' | 'active' | 'archived';

export function groupPickerFilter(value: string): GroupPickerFilter {
  return value === 'active' || value === 'archived' ? value : 'all';
}

export function groupPickerGroups<T extends { isarchived?: boolean | null }>(rows: T[], creating: boolean, filter: GroupPickerFilter) {
  const active = rows.filter(row => row.isarchived === false);
  const archived = rows.filter(row => row.isarchived === true);
  return {
    activeCount: active.length,
    archivedCount: archived.length,
    eligible: creating || filter === 'active' ? active : filter === 'archived' ? archived : rows,
  };
}
