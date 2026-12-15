export type ExpenseSplit = { userid: string; amount_cents: number };

export function validExpenseSplits(rows: unknown): ExpenseSplit[] | null {
  if (!Array.isArray(rows)) return null;
  const unique = new Set<string>();
  let total = 0;
  for (const row of rows) {
    if (typeof row?.userid !== 'string' || !row.userid.trim() || unique.has(row.userid) ||
        !Number.isSafeInteger(row.amount_cents) || row.amount_cents <= 0) return null;
    unique.add(row.userid);
    total += row.amount_cents;
    if (!Number.isSafeInteger(total)) return null;
  }
  return rows;
}
