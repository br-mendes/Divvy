type BalanceBasis = 'confirmed_payments' | 'expenses_only';
const day = (date: string) => date.split('-').reverse().join('/');

export function balancePresentation(from: string, to: string, basis?: BalanceBasis) {
  const period = from && to ? `${day(from)} a ${day(to)}`
    : from ? `Desde ${day(from)}` : to ? `Até ${day(to)}` : 'Todas as datas';
  const scope = basis === 'confirmed_payments'
    ? 'Saldo geral em reais. Só entram acertos confirmados no Divvy; acertos pendentes não são descontados.'
    : from || to
      ? 'Saldo das despesas do período em reais. O filtro não desconta acertos. Consulte o saldo geral sem filtro para ver os acertos confirmados, quando disponíveis.'
      : 'Saldo das despesas em reais. Este cálculo não desconta acertos nem pagamentos já feitos.';
  return { period, scope };
}

const brasilia = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});
export function balanceCalculatedAt(timestamp?: string) {
  if (!timestamp) return null;
  const instant = new Date(timestamp);
  return Number.isFinite(instant.getTime()) ? `${brasilia.format(instant)} (horário de Brasília)` : null;
}

export type BalanceFilter = 'all' | 'credit' | 'debit' | 'zero';
export function filterBalanceMembers<T extends { net_balance: number }>(rows: T[], filter: BalanceFilter): T[] {
  return filter === 'all' ? rows
    : rows.filter(row => filter === 'credit' ? row.net_balance > 0 : filter === 'debit' ? row.net_balance < 0 : row.net_balance === 0);
}

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
export const balanceCurrency = (value: number) => brl.format(Object.is(value, -0) ? 0 : value);
