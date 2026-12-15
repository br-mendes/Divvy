export function recurringParticipantDetails(ids: readonly string[], labels: ReadonlyMap<string,string>) {
  const known: { id: string; label: string }[] = [];
  let unavailable = 0;
  for (const id of new Set(ids)) {
    const label = labels.get(id);
    if (label) known.push({id,label});
    else unavailable += 1;
  }
  return { known, unavailable };
}

export function recurrenceMonthView<T extends {month:string;cents:number}>(months: readonly T[], month: string) {
  if (!month) return months;
  return months.filter(row=>row.month===month);
}

export function recurrenceProjectionReadState(status:number):'session'|'forbidden'|'unavailable'|'error' {
  return status===401 ? 'session' : status===403 ? 'forbidden' : status===404 ? 'unavailable' : 'error';
}

export function setRecurrenceMonthsOpen(previous:ReadonlySet<string>, months:readonly string[], open:boolean) {
  const next=new Set(previous);
  for(const month of months) {
    if(open) next.add(month); else next.delete(month);
  }
  return next;
}

export function visibleProjectionAmount(months:readonly {cents:number}[]) {
  return months.reduce((total,month)=>total+month.cents,0);
}
