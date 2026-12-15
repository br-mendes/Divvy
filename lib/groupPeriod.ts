export function localDateISO(date: Date) {
  return [
    String(date.getFullYear()).padStart(4,'0'),
    String(date.getMonth()+1).padStart(2,'0'),
    String(date.getDate()).padStart(2,'0'),
  ].join('-');
}

const brasiliaCalendar = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
});

export function brasiliaGroupDay(now = new Date()) {
  const parts = brasiliaCalendar.formatToParts(now);
  return ['year','month','day'].map(key => parts.find(part => part.type === key)?.value).join('-');
}

const dateISO = (date: Date) => date.toISOString().slice(0,10);

export function groupMonthRange(offset = 0, now = new Date()) {
  const day = new Date(brasiliaGroupDay(now) + 'T00:00:00Z');
  const month = day.getUTCMonth() + offset;
  const year = day.getUTCFullYear();
  return { from: dateISO(new Date(Date.UTC(year,month,1))), to: dateISO(new Date(Date.UTC(year,month+1,0))) };
}

export function groupLast30Days(now = new Date()) {
  const to = brasiliaGroupDay(now);
  const start = new Date(to + 'T00:00:00Z');
  start.setUTCDate(start.getUTCDate() - 29);
  return { from: dateISO(start), to };
}

const display = (date: string) => date.split('-').reverse().join('/');
export function groupAppliedPeriodLabel(from: string, to: string) {
  if (validateGroupPeriod(from, to)) return 'Período inválido. Ajuste as datas.';
  if (from && to) return `De ${display(from)} a ${display(to)}, inclusive`;
  if (from) return `Desde ${display(from)}, inclusive`;
  if (to) return `Até ${display(to)}, inclusive`;
  return 'Todas as datas';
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


// A shared link must name each bound at most once. An invalid period is not "all dates".
export function readGroupPeriodQuery(query:Pick<URLSearchParams,'getAll'>) {
  const fromValues=query.getAll('from'), toValues=query.getAll('to');
  const from=fromValues[0]??'', to=toValues[0]??'';
  const repeated=fromValues.length>1||toValues.length>1;
  const issue=repeated?'O link tem datas repetidas. Escolha um único início e um único fim.':validateGroupPeriod(from,to);
  const params=new URLSearchParams();
  if(!issue) {
    if(from)params.set('from',from);
    if(to)params.set('to',to);
  }
  return {
    from:fromValues.length<=1&&!validateGroupPeriod(from,'')?from:'',
    to:toValues.length<=1&&!validateGroupPeriod('',to)?to:'',
    issue, params,
  };
}

export function updateGroupPeriodQuery(query:Pick<URLSearchParams,'toString'>,from:string,to:string) {
  const params=new URLSearchParams(query.toString());
  if(from)params.set('from',from);else params.delete('from');
  if(to)params.set('to',to);else params.delete('to');
  return params.toString();
}
