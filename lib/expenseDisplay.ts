import { formatExpenseAmount } from './expenseAmountInput';
import { validateGroupPeriod } from './groupPeriod';
import { recurringCategories } from './recurrence';
import { hundredths } from './splits';

export function displayedExpenseCategory(value: string | null | undefined) {
  if (!value?.trim()) return null;
  return Object.prototype.hasOwnProperty.call(recurringCategories, value)
    ? recurringCategories[value as keyof typeof recurringCategories] : value;
}

export function displayedExpenseDate(value: string | null | undefined) {
  // The expense date is a civil date, not a timestamp to shift across time zones.
  if (typeof value !== 'string' || (value.length !== 10 && !/^\d{4}-\d{2}-\d{2}T/.test(value))) return 'Data não informada';
  const day = value.slice(0, 10);
  return validateGroupPeriod(day, '') ? 'Data indisponível' : day.split('-').reverse().join('/');
}

export function displayedExpenseAmount(value: unknown) {
  const cents = hundredths(value);
  return cents !== null && cents > 0 ? { cents, label: formatExpenseAmount(cents) } : null;
}
