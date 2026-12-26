import { duplicateSettlementPairs } from './divvyPaymentReviewView';
import type { SettlementTransfer } from './settlement';

type MemberBalance = {
  user_id: string;
  full_name: string;
  email: string;
  role?: string | null;
  former?: true;
  total_paid: number;
  total_owes: number;
  net_balance: number;
  confirmed_adjustment: number;
};

const object = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === 'object' && !Array.isArray(v);
const number = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const count = (v: unknown): v is number => number(v) && Number.isSafeInteger(v) && v >= 0;
const text = (v: unknown): v is string => typeof v === 'string' && Boolean(v.trim());

function member(v: unknown): v is MemberBalance {
  return object(v) && text(v.user_id) && text(v.full_name) && typeof v.email === 'string'
    && (v.role == null || text(v.role))
    && (v.former === undefined || (v.former === true && v.role == null && v.email === ''))
    && number(v.total_paid) && number(v.total_owes) && number(v.net_balance)
    && number(v.confirmed_adjustment);
}

export function readBalanceListing(payload: unknown, expectedGroup: string) {
  if (!object(payload) || payload.ok !== true || payload.divvyId !== expectedGroup
      || !Array.isArray(payload.member_balances) || !payload.member_balances.every(member)
      || !count(payload.total_expenses)) return null;
  const members: MemberBalance[] = payload.member_balances;
  const ids = new Set(members.map(row => row.user_id));
  if (ids.size !== members.length) return null;

  const settlement = payload.settlement;
  if (!object(settlement)
      || (settlement.basis !== 'confirmed_payments' && settlement.basis !== 'expenses_only')
      || settlement.currency !== 'BRL' || !count(settlement.pendingCount)
      || !Array.isArray(settlement.transfers)) return null;
  const transfers = settlement.transfers;
  const isTransfer = (v: unknown): v is SettlementTransfer =>
    object(v) && text(v.fromUserId) && ids.has(v.fromUserId)
    && text(v.toUserId) && ids.has(v.toUserId) && v.fromUserId !== v.toUserId
    && count(v.amountCents) && v.amountCents > 0;
  if (!transfers.every(isTransfer) || duplicateSettlementPairs(transfers)) return null;
  const formerIds = new Set(members.filter(m => m.former).map(m => m.user_id));
  const historicalOnly = transfers.some(t => formerIds.has(t.fromUserId) || formerIds.has(t.toUserId));
  if ((historicalOnly ? settlement.historicalOnly !== true : settlement.historicalOnly !== undefined)) return null;

  return {
    members,
    totalExpenses: payload.total_expenses,
    calculatedAt: typeof payload.calculation_date === 'string' ? payload.calculation_date : undefined,
    settlement: { basis: settlement.basis, transfers, pendingCount: settlement.pendingCount, ...(historicalOnly ? { historicalOnly: true as const } : {}) } as {
      basis: 'confirmed_payments' | 'expenses_only'; transfers: SettlementTransfer[]; pendingCount: number; historicalOnly?: true;
    },
  };
}
