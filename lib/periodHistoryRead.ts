import { historicalPeriodRange } from './periodPanel';

export type PeriodHistoryRow = {
  id: string; period_from: string; period_to: string; status: 'closed' | 'open';
  closed_at?: string | null; reopened_at?: string | null;
};
export type PeriodHistoryRead =
  | { kind: 'ready'; rows: PeriodHistoryRow[] }
  | { kind: 'loading' | 'session' | 'forbidden' | 'unavailable' | 'error' | 'invalid' };

const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const object = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export function periodHistoryHttpFailure(status: number): PeriodHistoryRead {
  if (status === 401) return {kind:'session'};
  if (status === 403) return {kind:'forbidden'};
  if (status === 404) return {kind:'unavailable'};
  return {kind:'error'};
}

export function verifiedPeriodHistory(value: unknown, groupId: string): PeriodHistoryRead {
  if (!object(value) || value.ok !== true || typeof value.divvyId !== 'string'
    || value.divvyId.toLowerCase() !== groupId.toLowerCase() || !Array.isArray(value.periods)) return {kind:'invalid'};
  if (value.note === 'No periods table found.') return {kind:'unavailable'};

  const ids = new Set<string>();
  const ranges = new Set<string>();
  const rows: PeriodHistoryRow[] = [];
  for (const row of value.periods) {
    if (!object(row) || typeof row.id !== 'string' || !uuid.test(row.id) || (row.status !== 'closed' && row.status !== 'open'))
      return {kind:'invalid'};
    const groups = [row.divvyid,row.divvy_id].filter(id=>id!=null);
    if (!groups.length || groups.some(id=>typeof id!=='string'||id.toLowerCase()!==groupId.toLowerCase()))
      return {kind:'invalid'};
    const range = historicalPeriodRange(row.period_from,row.period_to);
    const id = row.id.toLowerCase();
    const rangeKey = range && range.from + '/' + range.to;
    if (!range || !rangeKey || ids.has(id) || ranges.has(rangeKey)) return {kind:'invalid'};
    ids.add(id); ranges.add(rangeKey);
    rows.push({id,period_from:range.from,period_to:range.to,status:row.status,
      closed_at:typeof row.closed_at==='string'?row.closed_at:null,
      reopened_at:typeof row.reopened_at==='string'?row.reopened_at:null});
  }
  return {kind:'ready',rows};
}
