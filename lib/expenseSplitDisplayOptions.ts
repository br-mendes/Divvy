type NamedShare = { label: string; amount_cents: number; percentageHundredths: number };

function fold(value: string) {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('pt-BR');
}

export function matchingSplitShares<T extends NamedShare>(rows: T[], query: string): T[] {
  const terms = fold(query).trim().split(/\s+/).filter(Boolean);
  return terms.length ? rows.filter(row => {
    const label = fold(row.label);
    return terms.every(term => label.includes(term));
  }) : rows;
}

const percentages = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });
export function displayedSplitPercentage(hundredths: number, cents?: number): string {
  // Distinguish a recorded zero allocation from a positive share below display precision.
  if (hundredths === 0 && cents !== 0) return '< 0,01%';
  return percentages.format(hundredths / 100) + '%';
}

export function shownSplitSubtotal(rows: NamedShare[], allCount: number): number | null {
  // Validated positive rows already have a safe full total; any subset also fits.
  return rows.length > 0 && rows.length < allCount ? rows.reduce((sum, row) => sum + row.amount_cents, 0) : null;
}

export function renderedSplitCopy(rows: NamedShare[], includePercentages: boolean, formatMoney: (cents: number) => string) {
  return rows.map(row => [
    row.label.replace(/\s+/g, ' '),
    formatMoney(row.amount_cents),
    ...(includePercentages ? [displayedSplitPercentage(row.percentageHundredths, row.amount_cents)] : []),
  ].join(' · ')).join('\n');
}
