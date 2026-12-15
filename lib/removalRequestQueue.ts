export type QueueOrder = 'oldest' | 'newest';

type QueueItem = {
  requestedbyemail?: string | null;
  targetuseremail?: string | null;
  reason: string | null;
  createdat: string;
};

export const removalPartyLabel = (email?: string | null) => email?.trim() || 'E-mail não disponível';

export function removalRequestQueue<T extends QueueItem>(rows: readonly T[], query: string, order: QueueOrder): T[] {
  const normalize = (value: string) => value.toLocaleLowerCase('pt-BR').normalize('NFD').replace(/\p{M}/gu, '');
  const terms = normalize(query).split(/\s+/).filter(Boolean);
  return rows.filter(row => {
    const index = normalize([row.requestedbyemail, row.targetuseremail, row.reason].filter(Boolean).join(' '));
    return terms.every(term => index.includes(term));
  }).map(row => ({row, time:Date.parse(row.createdat)})).sort((a, b) => {
    if (!Number.isFinite(a.time)) return Number.isFinite(b.time) ? 1 : 0;
    if (!Number.isFinite(b.time)) return -1;
    return order === 'oldest' ? a.time-b.time : b.time-a.time;
  }).map(item => item.row);
}
