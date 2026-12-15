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
