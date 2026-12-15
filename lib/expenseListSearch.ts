import { displayedExpenseCategory } from './expenseDisplay';

type SearchableExpense = {
  description?: string | null;
  category?: string | null;
  paidByUserId?: string | null;
};
const normalize = (value: string) => value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

function categoryKey(value?: string | null) {
  return JSON.stringify(displayedExpenseCategory(value)?.trim() || null);
}

export function listedExpenseCategoryOptions(rows: ReadonlyArray<SearchableExpense>) {
  const counts = new Map<string,{value: string; label: string; count: number}>();
  for (const row of rows) {
    const value = categoryKey(row.category);
    const existing = counts.get(value);
    if (existing) existing.count++;
    else counts.set(value, {
      value,
      label: displayedExpenseCategory(row.category)?.trim() || 'Sem categoria informada',
      count: 1,
    });
  }
  return [...counts.values()].sort((a,b) => a.label.localeCompare(b.label, 'pt-BR'));
}

export function filterListedExpenses<T extends SearchableExpense>(
  rows: T[], query: string, payerNames: ReadonlyMap<string, string>, category = '',
): T[] {
  const tokens = normalize(query).split(/\s+/).filter(Boolean);
  if (!tokens.length && !category) return rows;
  return rows.filter(row => {
    if (category && categoryKey(row.category) !== category) return false;
    const payer = row.paidByUserId ? payerNames.get(row.paidByUserId) : '';
    const text = normalize([row.description, row.category, displayedExpenseCategory(row.category), payer].map(value => typeof value === 'string' ? value : '').join(' '));
    return tokens.every(token => text.includes(token));
  });
}
