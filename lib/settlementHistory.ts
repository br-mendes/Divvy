export const historyViews = {
  all: 'Todos os acertos',
  awaiting_me: 'Aguardando minha confirmação',
  pending: 'Todos os pendentes',
  confirmed: 'Confirmados',
  rejected: 'Recusados',
  withdrawn: 'Cancelados',
} as const;
export type HistoryView = keyof typeof historyViews;
const emptyHistory: Record<HistoryView, string> = {
  all: 'Nenhum acerto registrado neste grupo.',
  awaiting_me: 'Nenhum acerto aguarda sua confirmação.',
  pending: 'Nenhum acerto pendente neste grupo.',
  confirmed: 'Nenhum acerto confirmado neste grupo.',
  rejected: 'Nenhum acerto recusado neste grupo.',
  withdrawn: 'Nenhum acerto cancelado neste grupo.',
};

export function emptySettlementHistoryMessage(view: HistoryView, page: number) {
  return page > 1
    ? 'Nenhum acerto nesta página. Use Anteriores para voltar no histórico.'
    : emptyHistory[view];
}

type Cursor = { created_at: string; id: string };
const idPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const timePattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/;

export function makeHistoryCursor({created_at, id}: Cursor) {
  if (!timePattern.test(created_at) || !Number.isFinite(Date.parse(created_at)) || !idPattern.test(id)) return null;
  // Do not round a PostgreSQL timestamp to JS Date's millisecond precision.
  return Buffer.from(JSON.stringify([created_at,id]),'utf8').toString('base64url');
}

export function parseHistoryFilter(params: URLSearchParams): {view: HistoryView; cursor: Cursor|null}|null {
  if (params.getAll('view').length>1 || params.getAll('after').length>1) return null;
  const view=params.get('view')??'all', encoded=params.get('after');
  if (!Object.prototype.hasOwnProperty.call(historyViews,view)) return null;
  if (encoded===null) return {view:view as HistoryView,cursor:null};
  if (!/^[A-Za-z0-9_-]{1,160}$/.test(encoded)) return null;
  try {
    const parts:unknown=JSON.parse(Buffer.from(encoded,'base64url').toString('utf8'));
    if (!Array.isArray(parts)||parts.length!==2||parts.some(p=>typeof p!=='string')) return null;
    const [created_at,id]=parts as string[];
    return makeHistoryCursor({created_at,id})===encoded?{view:view as HistoryView,cursor:{created_at,id}}:null;
  } catch { return null; }
}

export function historyAfter({created_at,id}: Cursor) {
  return `created_at.lt.${created_at},and(created_at.eq.${created_at},id.gt.${id})`;
}

// Compare the full PostgreSQL timestamp precision, even across equal milliseconds.
export function historyRowAfter(row: Cursor, before: Cursor) {
  const micros=(value:string)=>Number((/\.(\d{1,6})/.exec(value)?.[1]??'').padEnd(6,'0').slice(3));
  const timeOrder=Date.parse(row.created_at)-Date.parse(before.created_at)
    || micros(row.created_at)-micros(before.created_at);
  return timeOrder<0 || timeOrder===0&&row.id>before.id;
}
