import type { SettlementReport } from './settlementReport';

export function sameReportForReview(review: SettlementReport, current: SettlementReport | null) {
  return !!current && review.recipient === current.recipient &&
    review.amountCents === current.amountCents && review.paidOn === current.paidOn;
}

export function pendingPaymentMessage(from: string, to: string, viewer: string, recipientName: string) {
  if (viewer === to) return 'Só você pode confirmar este recebimento. O saldo ainda não foi ajustado.';
  if (viewer === from) return 'Aguardando a confirmação de ' + recipientName + '. O saldo ainda não foi ajustado.';
  return 'Só ' + recipientName + ' pode confirmar este recebimento. O saldo ainda não foi ajustado.';
}
