export function localDateISO(date: Date) {
  return [
    String(date.getFullYear()).padStart(4,'0'),
    String(date.getMonth()+1).padStart(2,'0'),
    String(date.getDate()).padStart(2,'0'),
  ].join('-');
}

export function groupMonthRange(offset = 0, now = new Date()) {
  const month = now.getMonth() + offset;
  const year = now.getFullYear();
  return { from: localDateISO(new Date(year,month,1)), to: localDateISO(new Date(year,month+1,0)) };
}

export function groupLast30Days(now = new Date()) {
  const start = new Date(now.getFullYear(),now.getMonth(),now.getDate()-29);
  return { from: localDateISO(start), to: localDateISO(now) };
}
