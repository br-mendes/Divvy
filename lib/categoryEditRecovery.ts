type DraftBase = { id: string; name: string; color: string | null };
type CategoryPatch = { name?: string; color?: string | null; isarchived?: boolean };

export function categoryEditReceipt(result: Record<string, unknown>, id: string, groupId: string, patch: CategoryPatch) {
  const candidate = result.category;
  if (!candidate || typeof candidate !== 'object') return false;
  const row = candidate as Record<string, unknown>;
  const group = row.divvyid ?? row.divvy_id;
  return row.id === id && typeof group === 'string' && group.toLowerCase() === groupId.toLowerCase()
    && (patch.name === undefined || row.name === patch.name)
    && (patch.color === undefined || row.color === patch.color)
    && (patch.isarchived === undefined || row.isarchived === patch.isarchived);
}

export function currentCategoryDraft<T extends DraftBase & { isarchived: boolean }>(original: DraftBase, rows: readonly T[]) {
  const current = rows.find(row => row.id === original.id);
  if (!current || current.isarchived) return { kind: 'unavailable' } as const;
  if (current.name !== original.name || current.color !== original.color) return { kind: 'changed', current } as const;
  return { kind: 'unchanged' } as const;
}
