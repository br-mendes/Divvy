const normalize = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('pt-BR');

export function searchSettlementPage<T>(rows: T[], query: string, textFor: (row: T) => string): T[] {
  const terms = normalize(query).trim().split(/\s+/).filter(Boolean);
  if (!terms.length) return rows;
  return rows.filter(row => {
    const text = normalize(textFor(row));
    return terms.every(term => text.includes(term));
  });
}
