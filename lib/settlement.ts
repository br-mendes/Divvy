export type SettlementBalance = { userId: string; balanceCents: number };
export type SettlementTransfer = { fromUserId: string; toUserId: string; amountCents: number };

const sortAccounts = (a: { userId: string; cents: number }, b: { userId: string; cents: number }) =>
  b.cents - a.cents || (a.userId < b.userId ? -1 : a.userId > b.userId ? 1 : 0);

// A proposal is only a calculation. It neither records nor sends a payment.
export function suggestSettlement(balances: SettlementBalance[]): SettlementTransfer[] | null {
  const seen = new Set<string>();
  const payers: Array<{userId: string; cents: number}> = [];
  const recipients: Array<{userId: string; cents: number}> = [];
  let total = 0n;
  for (const {userId, balanceCents} of balances) {
    if (typeof userId !== 'string' || !userId || seen.has(userId) || !Number.isSafeInteger(balanceCents)) return null;
    seen.add(userId);
    total += BigInt(balanceCents);
    if (balanceCents < 0) payers.push({userId,cents:-balanceCents});
    if (balanceCents > 0) recipients.push({userId,cents:balanceCents});
  }
  if (total !== 0n) return null;
  payers.sort(sortAccounts);
  recipients.sort(sortAccounts);
  const result: SettlementTransfer[] = [];
  let p = 0, c = 0;
  while (p < payers.length && c < recipients.length) {
    const payer = payers[p], recipient = recipients[c];
    const amount = Math.min(payer.cents, recipient.cents);
    result.push({fromUserId:payer.userId,toUserId:recipient.userId,amountCents:amount});
    payer.cents -= amount;
    recipient.cents -= amount;
    if (!payer.cents) p++;
    if (!recipient.cents) c++;
  }
  return p === payers.length && c === recipients.length ? result : null;
}

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
export function settlementMoney(cents: number) {
  if (!Number.isSafeInteger(cents) || cents < 0) return '—';
  const integer = BigInt(cents);
  const fraction = String(integer % 100n).padStart(2,'0');
  return brl.formatToParts(integer / 100n).map(part => part.type === 'fraction' ? fraction : part.value).join('');
}
