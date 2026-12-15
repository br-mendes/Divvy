import { parseExpenseAmount } from './expenseAmountInput';
import { displayedExpenseAmount } from './expenseDisplay';

export type ExpenseAmountBounds = { minimum: number | null; maximum: number | null };
export type ExpenseAmountDraft = { minimum: string; maximum: string };
export const EMPTY_AMOUNT_DRAFT: ExpenseAmountDraft = { minimum: '', maximum: '' };
export const EMPTY_AMOUNT_BOUNDS: ExpenseAmountBounds = { minimum: null, maximum: null };

export function readExpenseAmountBounds(draft: ExpenseAmountDraft) {
  const minimum = draft.minimum.trim() ? parseExpenseAmount(draft.minimum) : null;
  const maximum = draft.maximum.trim() ? parseExpenseAmount(draft.maximum) : null;
  if (draft.minimum.trim() && minimum === null)
    return { error: 'Informe o valor mínimo em reais, com até duas casas decimais.', field: 'minimum' } as const;
  if (draft.maximum.trim() && maximum === null)
    return { error: 'Informe o valor máximo em reais, com até duas casas decimais.', field: 'maximum' } as const;
  if (minimum !== null && maximum !== null && minimum > maximum)
    return { error: 'O valor máximo deve ser igual ou superior ao mínimo.', field: 'maximum' } as const;
  return { bounds: { minimum, maximum } } as const;
}

export function filterListedExpenseAmounts<T extends { amount?: unknown }>(rows: T[], { minimum, maximum }: ExpenseAmountBounds): T[] {
  if (minimum === null && maximum === null) return rows;
  return rows.filter(row => {
    const cents = displayedExpenseAmount(row.amount)?.cents;
    return cents !== undefined && (minimum === null || cents >= minimum) && (maximum === null || cents <= maximum);
  });
}
