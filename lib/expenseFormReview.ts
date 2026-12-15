import { parseExpenseAmount } from './expenseAmountInput';

export function exactExpenseReview(total: number | null, ids: string[], input: Readonly<Record<string,string>>) {
  const invalid: string[] = [];
  const rows: {userid: string; amount_cents: number}[] = [];
  let assigned = 0;
  for (const userid of ids) {
    const text = input[userid]?.trim();
    if (!text) continue;
    const amount = parseExpenseAmount(text);
    if (amount === null) { invalid.push(userid); continue; }
    if (!amount) continue;
    rows.push({userid, amount_cents: amount});
    assigned += amount;
  }
  return {
    invalid, rows,
    difference: total !== null && invalid.length === 0 && Number.isSafeInteger(assigned) ? total - assigned : null,
  };
}

export function currentExpenseParticipants(ids: readonly string[], selected: ReadonlySet<string>) {
  return ids.filter(id => selected.has(id));
}
