export type PeriodHistoryStatus = 'all' | 'closed' | 'open';

export function periodHistoryView<T extends {id:string;period_from?:string|null;period_to?:string|null;status:string}>(rows: T[], status: PeriodHistoryStatus): T[] {
  const date = (value?: string|null) => typeof value === 'string' ? value : '';
  return rows.filter(row => row && (status === 'all' || row.status === status))
    .sort((a,b) => date(b.period_from).localeCompare(date(a.period_from))
      || date(b.period_to).localeCompare(date(a.period_to)) || String(a.id).localeCompare(String(b.id)));
}
