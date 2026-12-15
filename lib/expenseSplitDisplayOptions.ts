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
export function displayedSplitPercentage(hundredths: number): string {
  return percentages.format(hundredths / 100) + '%';
}

export function renderedSplitCopy(rows: NamedShare[], includePercentages: boolean, formatMoney: (cents: number) => string) {
  return rows.map(row => [
    row.label.replace(/\s+/g, ' '),
    formatMoney(row.amount_cents),
    ...(includePercentages ? [displayedSplitPercentage(row.percentageHundredths)] : []),
  ].join(' · ')).join('\n');
}
