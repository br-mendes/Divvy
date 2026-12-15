import { displayedExpenseCategory } from './expenseDisplay';

type SearchableExpense = {
  description?: string | null;
  category?: string | null;
  paidByUserId?: string | null;
};
const normalize = (value: string) => value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

export function filterListedExpenses<T extends SearchableExpense>(
  rows: T[], query: string, payerNames: ReadonlyMap<string, string>,
): T[] {
  const tokens = normalize(query).split(/\s+/).filter(Boolean);
  if (!tokens.length) return rows;
  return rows.filter(row => {
    const payer = row.paidByUserId ? payerNames.get(row.paidByUserId) : '';
    const text = normalize([row.description, row.category, displayedExpenseCategory(row.category), payer].map(value => typeof value === 'string' ? value : '').join(' '));
    return tokens.every(token => text.includes(token));
  });
}
