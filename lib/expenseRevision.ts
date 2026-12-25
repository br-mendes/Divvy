// Revisions are decimal strings, not JavaScript numbers (PostgreSQL bigint).
const maxRevision = '9223372036854775807';
export function isExpenseRevision(value: unknown): value is string {
  return typeof value === 'string' && /^[1-9][0-9]{0,18}$/.test(value) &&
    (value.length < 19 || value <= maxRevision);
}

export function expenseRevisionTag(value: unknown): string | null {
  return isExpenseRevision(value) ? '"' + value + '"' : null;
}

export function expenseRevisionFromTag(value: string | null): string | null {
  const match = value && /^"([1-9][0-9]{0,18})"$/.exec(value);
  return match && isExpenseRevision(match[1]) ? match[1] : null;
}
