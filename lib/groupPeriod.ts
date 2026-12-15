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

// Match the export's inclusive date-only interval and preserve optional bounds.
export function validateGroupPeriod(from: string, to: string): string | null {
  const isDate = (value: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value < '0001-01-01') return false;
    const date = new Date(value + 'T00:00:00Z');
    return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === value;
  };
  if ((from && !isDate(from)) || (to && !isDate(to))) return 'Informe datas válidas para o período.';
  if (from && to && from > to) return 'A data inicial não pode ser posterior à data final.';
  return null;
}
