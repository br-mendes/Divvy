export const requestStatusLabels = {
  pending: 'Pendente',
  approved: 'Aprovada',
  rejected: 'Rejeitada',
  cancelled: 'Cancelada',
} as const;
export type RequestStatus = keyof typeof requestStatusLabels;

export function filterRequestHistory<T extends { status: string }>(requests: readonly T[], filter: RequestStatus | 'all') {
  return filter === 'all' ? requests : requests.filter(row => row.status === filter);
}

const requestDate = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' });
export function requestHistoryDate(value: string | null | undefined) {
  const timestamp = value ? Date.parse(value) : NaN;
  return Number.isFinite(timestamp) ? requestDate.format(timestamp) : null;
}

export function matchesRequestSearch(query: string, fields: readonly (string | null | undefined)[]) {
  const normalize = (value: string) => value.toLocaleLowerCase('pt-BR').normalize('NFD').replace(/\p{M}/gu, '');
  const terms = normalize(query).split(/\s+/).filter(Boolean);
  if (!terms.length) return true;
  const text = normalize(fields.filter(Boolean).join(' '));
  return terms.every(term => text.includes(term));
}

export type RequestHistoryOrder = 'newest' | 'oldest';

export function orderRequestHistory<T extends { createdat: string }>(rows: readonly T[], order: RequestHistoryOrder): T[] {
  return rows.map(row => ({ row, time: Date.parse(row.createdat) })).sort((a, b) => {
    if (!Number.isFinite(a.time)) return Number.isFinite(b.time) ? 1 : 0;
    if (!Number.isFinite(b.time)) return -1;
    return order === 'oldest' ? a.time - b.time : b.time - a.time;
  }).map(({ row }) => row);
}
