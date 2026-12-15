// Interpret values as reais, never as a digit stream representing cents.
// A dot with three following digits is ambiguous without a comma, so reject it.
export function parseExpenseAmount(text: string): number | null {
  const raw = text.trim().replace(/^R\$\s*/i, '');
  const plain = /^(\d+)(?:[.,](\d{1,2}))?$/.exec(raw);
  const grouped = !plain && /^(\d{1,3}(?:\.\d{3})+),(\d{1,2})$/.exec(raw);
  const match = plain || grouped;
  if (!match) return null;
  const cents = Number(match[1].replace(/\./g, '') + (match[2] ?? '').padEnd(2, '0'));
  return Number.isSafeInteger(cents) ? cents : null;
}

export function expenseAmountDecimal(cents: number): string {
  const digits = String(cents).padStart(3, '0');
  return digits.slice(0, -2) + '.' + digits.slice(-2);
}

const reais = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });

export function formatExpenseAmount(cents: number): string {
  const [whole, fraction] = expenseAmountDecimal(cents).split('.');
  return `R$ ${reais.format(Number(whole))},${fraction}`;
}
