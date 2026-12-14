import type { SettlementBalance } from './settlement';

export type ConfirmedPayment = {from_user_id:string; to_user_id:string; amount_cents:number};

// Expense net is positive when the member has a credit. An outgoing transfer
// reduces their debt, while an incoming transfer reduces their credit.
export function applyConfirmedPayments(balances: SettlementBalance[], rows: ConfirmedPayment[]) {
  const changes = new Map(balances.map(r=>[r.userId,0n]));
  if (changes.size!==balances.length || balances.some(r=>!Number.isSafeInteger(r.balanceCents))) return null;
  for (const row of rows) {
    const debit=changes.get(row.from_user_id), credit=changes.get(row.to_user_id);
    if (debit===undefined || credit===undefined || row.from_user_id===row.to_user_id
        || !Number.isSafeInteger(row.amount_cents) || row.amount_cents<=0) return null;
    const amount=BigInt(row.amount_cents);
    changes.set(row.from_user_id,debit+amount);
    changes.set(row.to_user_id,credit-amount);
  }
  const max=BigInt(Number.MAX_SAFE_INTEGER);
  const out=[];
  for (const row of balances) {
    const change=changes.get(row.userId)!;
    const balance=BigInt(row.balanceCents)+change;
    if (change>max||change< -max||balance>max||balance< -max) return null;
    out.push({userId:row.userId,balanceCents:Number(balance),adjustmentCents:Number(change)});
  }
  return out;
}
