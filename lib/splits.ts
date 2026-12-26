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

type Charge = { id: string; paidbyuserid: string; amount: number | string; currency: string | null };
type Allocation = { expenseid: string; participantuserid: string; amountowed: number | string };

// Expense-only totals. Settlements are presented separately in Payments.
export function expenseBalancesCents(memberIds: string[], expenses: Charge[], splits: Allocation[]) {
  const accounts = new Map(memberIds.map(id => [id, { paid: 0, owed: 0 }]));
  if (accounts.size !== memberIds.length) return null;
  const remaining = new Map<string, number>();
  const pairs = new Set<string>();
  for (const expense of expenses) {
    const account = accounts.get(expense.paidbyuserid);
    const amount = hundredths(expense.amount);
    if (!account || !amount || remaining.has(expense.id) || expense.currency !== 'BRL') return null;
    remaining.set(expense.id, amount);
    account.paid += amount;
    if (!Number.isSafeInteger(account.paid)) return null;
  }
  for (const row of splits) {
    const open = remaining.get(row.expenseid);
    const amount = hundredths(row.amountowed);
    const account = accounts.get(row.participantuserid);
    const pair = row.expenseid + '/' + row.participantuserid;
    if (open === undefined || amount === null || !account || pairs.has(pair) || amount > open) return null;
    pairs.add(pair);
    remaining.set(row.expenseid, open - amount);
    account.owed += amount;
    if (!Number.isSafeInteger(account.owed)) return null;
  }
  if ([...remaining.values()].some(n => n !== 0)) return null;
  return Array.from(accounts, ([userId, { paid, owed }]) => ({
    userId, paidCents: paid, owedCents: owed, balanceCents: paid - owed,
  }));
}

export function expenseBalances(memberIds: string[], expenses: Charge[], splits: Allocation[]) {
  return expenseBalancesCents(memberIds, expenses, splits)?.map(({userId, paidCents, owedCents, balanceCents}) => ({
    userId, paid: paidCents / 100, owed: owedCents / 100, balance: balanceCents / 100,
  })) ?? null;
}
