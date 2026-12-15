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

const participantOrder = new Intl.Collator('pt-BR', { sensitivity: 'base', numeric: true });
export type SplitOrder = 'saved' | 'amount' | 'name';

export function expenseSplitPresentation(rows: ExpenseSplit[], names: ReadonlyMap<string, string>, order: SplitOrder) {
  const total = rows.reduce((sum, row) => sum + row.amount_cents, 0);
  const entries = rows.map((row, index) => ({
    ...row,
    label: names.get(row.userid)?.trim() || `Integrante ${index + 1}`,
    // Derive the display-only ratio with integer arithmetic; never round the allocation itself.
    percentageHundredths: Number((BigInt(row.amount_cents) * 10000n + BigInt(total) / 2n) / BigInt(total)),
  }));
  if (order === 'name') entries.sort((a, b) => participantOrder.compare(a.label, b.label));
  if (order === 'amount') entries.sort((a, b) => b.amount_cents - a.amount_cents);
  return { entries, total };
}

export function compareExpenseSplitTotal(total: number, expected: number | null) {
  if (expected === null || expected < 0) return { kind: 'unknown' } as const;
  if (total === expected) return { kind: 'equal' } as const;
  return { kind: total < expected ? 'short' : 'over', cents: Math.abs(total - expected) } as const;
}
