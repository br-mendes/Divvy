import { parseExpenseAmount } from './expenseAmountInput';
import { hundredths } from './splits';

type Mode = 'equal' | 'exact' | 'percentage';

export function removedExpenseAllocationIds(
  mode: Mode, active: readonly string[], selected: ReadonlySet<string>, draft: Readonly<Record<string, string>>,
) {
  const eligible = new Set(active);
  if (mode === 'equal') return [...selected].filter(id => !eligible.has(id));
  const parse = mode === 'exact' ? parseExpenseAmount : hundredths;
  return Object.keys(draft).filter(id =>
    !eligible.has(id) && !!draft[id].trim() && parse(draft[id]) !== 0,
  );
}

export function exactRemainderForPayer(
  payer: string, active: readonly string[], inputs: Readonly<Record<string, string>>, difference: number | null,
) {
  return payer && active.includes(payer) && !inputs[payer]?.trim() && difference !== null &&
    Number.isSafeInteger(difference) && difference > 0 ? difference : null;
}
