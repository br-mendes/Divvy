type ExpenseCsvRow = {
  id: string;
  date: string | null;
  description: string | null;
  category: string | null;
  amount: number | string | null;
  currency: string | null;
  locked: boolean | null;
};

function textCell(value: string | null) {
  const text = (value ?? '').replace(/\0/g, '');
  const safe = /^[\t\r\n]|^[\s\p{Cf}]*[=+@\-\uFF1D\uFF0B\uFF0D\uFF20]/u.test(text) ? "'" + text : text;
  return '"' + safe.replace(/"/g, '""') + '"';
}

function decimalCell(amount: ExpenseCsvRow['amount']) {
  if (amount === null) return '';
  const match = /^(-?\d+)(?:\.(\d{1,2}))?$/.exec(String(amount));
  if (!match) throw new Error('Invalid expense amount');
  return match[1] + ',' + (match[2] ?? '').padEnd(2, '0');
}

export const expenseCsvHeader = '\uFEFFData;Descrição;Categoria;Valor;Moeda;Bloqueada;ID\r\n';
export function expenseCsvLine(row: ExpenseCsvRow) {
  return [
    textCell(row.date), textCell(row.description), textCell(row.category),
    decimalCell(row.amount), textCell(row.currency), textCell(row.locked === null ? 'Não informado' : row.locked ? 'Sim' : 'Não'), textCell(row.id),
  ].join(';') + '\r\n';
}

export function exportPeriod(params: URLSearchParams) {
  const read = (key: string) => {
    const all = params.getAll(key);
    if (!all.length || all.length === 1 && all[0] === '') return null;
    const value = all[0];
    if (all.length !== 1 || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value < '0001-01-01') return undefined;
    const date = new Date(value + 'T00:00:00Z');
    return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === value ? value : undefined;
  };
  const from = read('from'), to = read('to');
  return from === undefined || to === undefined || (from && to && from > to) ? null : { from, to };
}

export function expenseCsvFilename(group: string, period: NonNullable<ReturnType<typeof exportPeriod>>) {
  const limit = period.from || period.to ? `-${period.from ?? 'inicio'}_a_${period.to ?? 'fim'}` : '';
  return `divvy-despesas-${group.toLowerCase()}${limit}.csv`;
}

export function expenseCsvPeriodLabel(period: ReturnType<typeof exportPeriod>) {
  if (!period) return 'Período inválido';
  const day = (value: string) => value.split('-').reverse().join('/');
  return period.from && period.to ? day(period.from) + ' a ' + day(period.to)
    : period.from ? 'Desde ' + day(period.from) : period.to ? 'Até ' + day(period.to) : 'Todas as datas';
}
