export function hasScopedExpenseRows(rows: readonly unknown[], groupId: string) {
  const seen = new Set<string>();
  return rows.every(row => {
    if (!row || typeof row !== 'object') return false;
    const { id, divvyId, paidByUserId, category, description, date } = row as Record<string, unknown>;
    if (typeof id !== 'string' || !id.trim() || seen.has(id.toLowerCase()) || divvyId !== groupId) return false;
    if (![paidByUserId, category, description, date].every(field => field == null || typeof field === 'string')) return false;
    seen.add(id.toLowerCase());
    return true;
  });
}
