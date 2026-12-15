import { displayedExpenseAmount } from './expenseDisplay';
import { validateGroupPeriod } from './groupPeriod';

export type ExpenseLockFilter = 'all' | 'locked' | 'unlocked' | 'unknown';
type Row = { locked?: unknown; date?: string | null; amount?: unknown };

export function expenseLockFilter(value: string): ExpenseLockFilter {
  return value === 'locked' || value === 'unlocked' || value === 'unknown' ? value : 'all';
}

export function listExpenseLock(value: unknown): Exclude<ExpenseLockFilter, 'all'> {
  return value === true ? 'locked' : value === false ? 'unlocked' : 'unknown';
}

export function lockedExpenseRows<T extends Row>(rows: T[], filter: ExpenseLockFilter): T[] {
  return filter === 'all' ? rows : rows.filter(row => listExpenseLock(row.locked) === filter);
}

export const EXPENSE_CARD_BATCH = 12;

export function expenseCardWindow<T>(rows: T[], scope: string, state: { scope: string; limit: number }) {
  const limit = state.scope === scope ? Math.max(EXPENSE_CARD_BATCH, state.limit) : EXPENSE_CARD_BATCH;
  return {
    rows: rows.slice(0, limit),
    remaining: Math.max(0, rows.length - limit),
    nextLimit: limit + EXPENSE_CARD_BATCH,
  };
}

function expenseMonth(date: string | null | undefined) {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}(?:T|$)/.test(date)) return '';
  const civil = date.slice(0, 10);
  return validateGroupPeriod(civil, '') ? '' : civil.slice(0, 7);
}

const monthLabel = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' });

export function expenseMonthlyBreakdown(rows: Row[]) {
  const months = new Map<string, { month: string; label: string; count: number; cents: number | null }>();
  for (const row of rows) {
    const month = expenseMonth(row.date);
    const entry = months.get(month) ?? {
      month, label: month ? monthLabel.format(new Date(month + '-01T00:00:00Z')) : 'Data não informada ou inválida',
      count: 0, cents: 0,
    };
    entry.count++;
    const amount = displayedExpenseAmount(row.amount)?.cents ?? null;
    entry.cents = entry.cents !== null && amount !== null && Number.isSafeInteger(entry.cents + amount)
      ? entry.cents + amount : null;
    months.set(month, entry);
  }
  return [...months.values()].sort((a, b) => b.month.localeCompare(a.month));
}
