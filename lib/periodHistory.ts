export type PeriodHistoryStatus = 'all' | 'closed' | 'open';

export type PeriodHistoryOrder = 'recent' | 'oldest';

export function periodHistoryView<T extends {id:string;period_from?:string|null;period_to?:string|null;status:string}>(rows: T[], status: PeriodHistoryStatus, order: PeriodHistoryOrder = 'recent'): T[] {
  const date = (value?: string|null) => typeof value === 'string' ? value : '';
  const direction = order === 'oldest' ? 1 : -1;
  return rows.filter(row => row && (status === 'all' || row.status === status))
    .sort((a,b) => direction * (date(a.period_from).localeCompare(date(b.period_from))
      || date(a.period_to).localeCompare(date(b.period_to))) || String(a.id).localeCompare(String(b.id)));
}
