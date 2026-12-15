export const balanceReadIssue = (status?:number) => status===401 ? 'session'
  : status===403||status===404 ? 'access' : status!==undefined && status>=200 && status<300 ? 'invalid' : 'error';

export function historyPaymentInRange(paidOn:string,from:string,to:string) {
  return (!from || paidOn>=from) && (!to || paidOn<=to) && (!from || !to || from<=to);
}

export function duplicateSettlementPairs(transfers:readonly {fromUserId:string;toUserId:string}[]) {
  return new Set(transfers.map(transfer=>JSON.stringify([transfer.fromUserId,transfer.toUserId]))).size!==transfers.length;
}

export function paymentDecisionDetailsMatch(body:unknown, expected:{from_user_id:string;to_user_id:string;amount_cents:number;paid_on:string}) {
  if (!body || typeof body!=='object' || !('record' in body)) return false;
  const row=body.record;
  if (!row || typeof row!=='object') return false;
  const r=row as Record<string,unknown>;
  return r.from_user_id===expected.from_user_id && r.to_user_id===expected.to_user_id
    && r.amount_cents===expected.amount_cents && r.paid_on===expected.paid_on;
}
