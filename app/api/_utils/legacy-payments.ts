import type { SupabaseClient } from '@supabase/supabase-js';
import { settlementAccess, settlementFailure } from './settlements';
import { uuid } from '@/lib/recurrence';

// Only the declared historical schema can be read; do not probe aliases and infer an empty ledger.
export const legacyPaymentFields='id,divvyid,createdby,from_userid,to_userid,amount_cents,currency,paid_at,note,createdat';
export const unsupportedLegacyPayment=()=>settlementFailure(501,'O registro antigo de pagamentos está disponível apenas para consulta.');
export const unavailableLegacyPayment=()=>settlementFailure(503,'Não foi possível consultar o histórico antigo de pagamentos.');

export async function legacyPaymentAccess(divvyId:string) {
  const access=await settlementAccess(divvyId);
  if (access.response) return access;
  return {...access,db:access.db as unknown as SupabaseClient};
}
export function validLegacyPayment(value:unknown,groupId:string,id?:string) {
  if (!value||typeof value!=='object'||Array.isArray(value)) return false;
  const row=value as Record<string,unknown>;
  return uuid(row.id)&&(id===undefined||row.id===id)&&row.divvyid===groupId
    && (row.createdby===null||uuid(row.createdby))&&uuid(row.from_userid)&&uuid(row.to_userid)
    && typeof row.amount_cents==='number'&&Number.isSafeInteger(row.amount_cents)
    && typeof row.currency==='string'&&Boolean(row.currency.trim())
    && typeof row.paid_at==='string'&&Number.isFinite(Date.parse(row.paid_at))
    && typeof row.createdat==='string'&&Number.isFinite(Date.parse(row.createdat))
    && (row.note===null||typeof row.note==='string');
}
