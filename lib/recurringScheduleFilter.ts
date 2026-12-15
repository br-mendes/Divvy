export type RecurringView = 'all' | 'due' | 'upcoming' | 'paused';

export function recurringView<T extends {active:boolean;next_on:string}>(rows: T[], view: RecurringView, today: string): T[] {
  if (view === 'all') return rows;
  if (view === 'paused') return rows.filter(row => !row.active);
  return rows.filter(row => row.active && (view === 'due' ? row.next_on <= today : row.next_on > today));
}
