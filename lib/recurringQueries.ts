const normalized = (value: string) => value.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('pt-BR');

export function recurringTextQuery<T>(rows: T[], query: string, searchable: (row: T) => string): T[] {
  const terms = normalized(query).trim().split(/\s+/).filter(Boolean);
  if (!terms.length) return rows;
  return rows.filter(row => {
    const label = normalized(searchable(row));
    return terms.every(term => label.includes(term));
  });
}

export function recurringSplitPreview(amountCents: number | null, people: number) {
  if (amountCents === null || !Number.isSafeInteger(amountCents) || amountCents < 1 || amountCents > 999999999999 ||
      !Number.isInteger(people) || people < 1 || people > 100) return null;
  const base = Math.floor(amountCents / people);
  const extra = amountCents % people;
  return { base, extra, baseCount: people - extra };
}
