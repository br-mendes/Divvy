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

// Decimal amounts in reais, or percentages in hundredths of one percent.
export function hundredths(value: unknown): number | null {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const match = /^(\d+)(?:[.,](\d{1,2}))?$/.exec(String(value).trim());
  if (!match) return null;
  const amount = Number(match[1] + (match[2] ?? '').padEnd(2, '0'));
  return Number.isSafeInteger(amount) ? amount : null;
}

export function byPercentage(total: number, shares: Record<string, string>): Split[] | null {
  if (!Number.isSafeInteger(total) || total <= 0) return null;
  const rows = [];
  let sum = 0;
  for (const [userid, text] of Object.entries(shares)) {
    const weight = hundredths(text || '0');
    if (weight === null || weight > 10000) return null;
    if (!weight) continue;
    sum += weight;
    const product = BigInt(total) * BigInt(weight);
    rows.push({ userid, amount_cents: Number(product / 10000n), remainder: Number(product % 10000n) });
  }
  if (sum !== 10000) return null;
  const extra = total - rows.reduce((s, r) => s + r.amount_cents, 0);
  rows.sort((a, b) => b.remainder - a.remainder || a.userid.localeCompare(b.userid, 'en'));
  return prepareSplits(total, { splits: rows.map((row, i) => ({
    userid: row.userid, amount_cents: row.amount_cents + Number(i < extra),
  })) });
}
