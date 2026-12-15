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
