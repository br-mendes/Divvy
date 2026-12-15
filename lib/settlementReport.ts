import { expenseAmountDecimal, parseExpenseAmount } from './expenseAmountInput';
import { calendarDate, uuid } from './recurrence';
import { settlementReceipt } from './financialPanelState';

export type SettlementReport = { recipient: string; amountCents: number; amount: string; paidOn: string };

export function settlementAmount(text: string) {
  const cents = parseExpenseAmount(text);
  return cents && cents <= 999999999999 ? cents : null;
}

export function prepareSettlementReport(values: {recipient: unknown; amount: unknown; paidOn: unknown}, today: string, currentUser: string): SettlementReport | null {
  const { recipient, amount, paidOn } = values;
  const cents = typeof amount === 'string' ? settlementAmount(amount) : null;
  if (!uuid(recipient) || recipient.toLowerCase() === currentUser.toLowerCase() || !cents ||
      !calendarDate(paidOn) || !calendarDate(today) || paidOn > today) return null;
  return {recipient:recipient.toLowerCase(),amountCents:cents,amount:expenseAmountDecimal(cents),paidOn};
}

export function confirmedSettlementReport(body: unknown, expected: SettlementReport, actor: string) {
  const receipt = settlementReceipt(body);
  if (!receipt || !uuid(receipt.id) || !body || typeof body !== 'object' || !('record' in body)) return null;
  const row = body.record as Record<string, unknown>;
  if (row.from_user_id !== actor || row.to_user_id !== expected.recipient ||
      row.amount_cents !== expected.amountCents || row.paid_on !== expected.paidOn) return null;
  return receipt;
}
