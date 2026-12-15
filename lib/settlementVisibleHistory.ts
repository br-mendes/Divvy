import type { SettlementState } from './settlementListing';

export const settlementDirections = {
  all: 'Todos os participantes',
  sent: 'Eu paguei',
  received: 'Eu recebi',
  others: 'Entre outros integrantes',
} as const;
export type SettlementDirection = keyof typeof settlementDirections;
type Row = { from_user_id:string; to_user_id:string; status:SettlementState; amount_cents:number };

export function filterSettlementDirection<T extends Row>(records:readonly T[], currentUser:string, direction:SettlementDirection) {
  return records.filter(({from_user_id,to_user_id}) => {
    if (direction === 'all') return true;
    if (direction === 'sent') return from_user_id === currentUser;
    if (direction === 'received') return to_user_id === currentUser;
    return from_user_id !== currentUser && to_user_id !== currentUser;
  });
}

export const settlementPageOrders = {
  original: 'Ordem dos registros',
  paid_recent: 'Pagamento mais recente',
  paid_oldest: 'Pagamento mais antigo',
  highest: 'Maior valor primeiro',
  lowest: 'Menor valor primeiro',
} as const;
export type SettlementPageOrder = keyof typeof settlementPageOrders;

export function orderSettlementPage<T extends { paid_on:string; amount_cents:number }>(
  records:readonly T[], order:SettlementPageOrder,
) {
  if (order === 'original') return [...records];
  return [...records].sort((a,b) => {
    if (order === 'paid_oldest' || order === 'paid_recent') {
      const date = a.paid_on.localeCompare(b.paid_on);
      return order === 'paid_oldest' ? date : -date;
    }
    const amount = a.amount_cents === b.amount_cents ? 0 : a.amount_cents < b.amount_cents ? -1 : 1;
    return order === 'lowest' ? amount : -amount;
  });
}

export function visibleSettlementTotals(records:readonly Row[]) {
  const totals = { confirmed:0n, pending:0n };
  for (const row of records) {
    if (row.status === 'confirmed' || row.status === 'pending') totals[row.status] += BigInt(row.amount_cents);
  }
  return totals;
}

const brl = new Intl.NumberFormat('pt-BR',{ style:'currency',currency:'BRL' });
export function visibleSettlementMoney(cents:bigint) {
  const fraction = String(cents % 100n).padStart(2,'0');
  return brl.formatToParts(cents / 100n).map(part => part.type === 'fraction' ? fraction : part.value).join('');
}
