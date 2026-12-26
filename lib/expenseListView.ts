import { displayedExpenseAmount } from './expenseDisplay';
import { validateGroupPeriod } from './groupPeriod';

type ExpenseRow = {date?: string | null; amount?: unknown; paidByUserId?: string | null};
export type ExpenseSort = 'original' | 'newest' | 'oldest' | 'highest' | 'lowest';

const sortOrders = new Set<string>(['original', 'newest', 'oldest', 'highest', 'lowest']);
export function expenseSort(value: string): ExpenseSort {
  return sortOrders.has(value) ? value as ExpenseSort : 'original';
}

function dateKey(date: string | null | undefined) {
  if (!date || !/^\d{4}-\d{2}-\d{2}(?:T|$)/.test(date)) return null;
  const day = date.slice(0,10);
  return validateGroupPeriod(day, '') ? null : day;
}

export function expensePayerKey(id: string | null | undefined) {
  return JSON.stringify(id?.trim() || null);
}

export function displayedExpensePayer(id: string, names: ReadonlyMap<string, string>, unknownLabel = 'Integrante sem nome') {
  const normalized = id.trim();
  return names.get(normalized)?.trim() || (/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(normalized)
    ? 'Integrante não identificado (' + normalized.slice(0, 8).toLowerCase() + ')' : unknownLabel);
}

export function listedExpensePayers(rows: readonly ExpenseRow[], names: ReadonlyMap<string,string>) {
  const byPayer = new Map<string,{value: string; label: string; count: number}>();
  let unknownOrdinal = 0;
  for (const row of rows) {
    const id = row.paidByUserId?.trim();
    const value = expensePayerKey(id);
    const item = byPayer.get(value);
    if (item) ++item.count;
    else {
      const known = id && names.get(id)?.trim();
      const label = id ? known || displayedExpensePayer(id, names, 'Integrante não identificado (' + (++unknownOrdinal) + ')') : 'Sem pagador informado';
      byPayer.set(value, {value, count: 1, label});
    }
  }
  return [...byPayer.values()].sort((a,b) => a.label.localeCompare(b.label,'pt-BR'));
}

export function expenseListView<T extends ExpenseRow>(rows: readonly T[], payer: string, order: ExpenseSort) {
  const matching = payer ? rows.filter(row => expensePayerKey(row.paidByUserId) === payer) : rows;
  const prepared = matching.map(row => ({
    row, date: dateKey(row.date), cents: displayedExpenseAmount(row.amount)?.cents ?? null,
  }));
  let subtotal: number | null = 0;
  for (const {cents} of prepared) {
    if (cents === null || !Number.isSafeInteger(subtotal + cents)) { subtotal = null; break; }
    subtotal += cents;
  }
  if (order !== 'original') prepared.sort((a,b) => {
    if (order === 'oldest' || order === 'newest') {
      if (a.date === b.date) return 0;
      if (a.date === null) return 1;
      if (b.date === null) return -1;
      return (a.date < b.date ? -1 : 1) * (order === 'oldest' ? 1 : -1);
    }
    if (a.cents === b.cents) return 0;
    if (a.cents === null) return 1;
    if (b.cents === null) return -1;
    return order === 'highest' ? b.cents - a.cents : a.cents - b.cents;
  });
  return {rows: prepared.map(({row}) => row), subtotal};
}
