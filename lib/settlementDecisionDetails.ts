import type { SettlementState } from './settlementListing';

type Details = { id: string; from_user_id: string; to_user_id: string; paid_on: string; amount_cents: number; status: SettlementState };
export type SettlementDecisionReview = {record: Details; status: Exclude<SettlementState,'pending'>};
const formatter = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

export function settlementDecisionMatches(review: SettlementDecisionReview, current: Details | undefined) {
  const original=review.record;
  return original.status==='pending' && current?.status==='pending'
    && current.id===original.id && current.from_user_id===original.from_user_id && current.to_user_id===original.to_user_id
    && current.paid_on===original.paid_on && current.amount_cents===original.amount_cents;
}

export function settlementDecisionTime(value: unknown) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/.test(value)) return null;
  const instant=new Date(value);
  if (!Number.isFinite(instant.getTime())) return null;
  return {raw:value,label:formatter.format(instant)};
}
