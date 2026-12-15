export type RecurringView = 'all' | 'due' | 'overdue' | 'today' | 'upcoming' | 'paused';

export function recurringView<T extends {active:boolean;next_on:string}>(rows: T[], view: RecurringView, today: string): T[] {
  if (view === 'all') return rows;
  if (view === 'paused') return rows.filter(row => !row.active);
  return rows.filter(row => {
    if (!row.active || !today) return false;
    if (view === 'due') return row.next_on <= today;
    if (view === 'overdue') return row.next_on < today;
    if (view === 'today') return row.next_on === today;
    return row.next_on > today;
  });
}

export function recurringCategory<T extends {category:string}>(rows: T[], category: string): T[] {
  return category ? rows.filter(row => row.category === category) : rows;
}

export type RecurringSort = 'date' | 'description' | 'amount';
const recurringTitleOrder = new Intl.Collator('pt-BR', { sensitivity: 'base', numeric: true });

export function sortRecurringSchedules<T extends {next_on:string;description:string;amount_cents:number}>(rows: readonly T[], order: RecurringSort): T[] {
  return [...rows].sort((a,b) => {
    const date = a.next_on.localeCompare(b.next_on);
    if (order === 'description') return recurringTitleOrder.compare(a.description,b.description) || date;
    if (order === 'amount') return b.amount_cents - a.amount_cents || date;
    return date;
  });
}
