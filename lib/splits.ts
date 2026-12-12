type Split = { userid: string; amount_cents: number };

export function prepareSplits(total: number, input: unknown): Split[] | null {
  if (!Number.isSafeInteger(total) || total < 0 || !input || typeof input !== 'object') return null;
  const body = input as Record<string, unknown>;
  const mode = body.mode ?? 'manual';
  if (mode !== 'equal' && mode !== 'manual') return null;
  const rows = mode === 'equal' ? body.userIds : body.splits;
  if (!Array.isArray(rows) || !rows.length) return null;
  const seen = new Set<string>();
  const result: Split[] = [];
  let remaining = total;
  for (const [i, row] of rows.entries()) {
    const id = mode === 'equal' ? row : row?.userid;
    if (typeof id !== 'string' || !id.trim() || id !== id.trim() || seen.has(id.toLowerCase())) return null;
    seen.add(id.toLowerCase());
    const cents = mode === 'equal'
      ? Math.floor(total / rows.length) + Number(i < total % rows.length)
      : row?.amountCents ?? row?.amount_cents;
    if (!Number.isSafeInteger(cents) || cents < 0 || cents > remaining) return null;
    remaining -= cents;
    result.push({ userid: id, amount_cents: cents });
  }
  return remaining === 0 ? result : null;
}
