// Prefer the active schema but validate the columns, even on an empty table.
const candidates = [
  { table: 'expense_categories', divvyCol: 'divvyid', idCol: 'id' },
  { table: 'expense_categories', divvyCol: 'divvy_id', idCol: 'id' },
  { table: 'categories', divvyCol: 'divvyid', idCol: 'id' },
  { table: 'categories', divvyCol: 'divvy_id', idCol: 'id' },
] as const;

export async function pickCategoriesSchema(supabase: any, operation: 'item' | 'update' | 'list' = 'item') {
  const extras = operation === 'update' ? ['updatedat', 'updated_at'] as const
    : operation === 'list' ? ['createdat', 'created_at'] as const : [null] as const;
  for (const candidate of candidates) {
    for (const extra of extras) {
      const columns = [candidate.idCol, candidate.divvyCol, operation === 'list' ? 'sortorder' : null, extra].filter(Boolean).join(',');
      const { error } = await supabase.from(candidate.table).select(columns).limit(1);
      if (!error) return { ...candidate, timeColumn: extra };
    }
  }
  return null;
}
