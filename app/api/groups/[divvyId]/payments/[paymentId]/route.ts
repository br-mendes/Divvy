import { NextResponse } from 'next/server';
import { noStore, settlementFailure } from '@/app/api/_utils/settlements';
import { legacyPaymentAccess, legacyPaymentFields, unavailableLegacyPayment, unsupportedLegacyPayment, validLegacyPayment } from '@/app/api/_utils/legacy-payments';
import { uuid } from '@/lib/recurrence';

export const dynamic='force-dynamic';

export async function GET(_req:Request,ctx:{params:Promise<{divvyId:string;paymentId:string}>}) {
  const {divvyId,paymentId}=await ctx.params;
  const c=await legacyPaymentAccess(divvyId);
  if (c.response) return c.response;
  if (!uuid(paymentId)) return settlementFailure(400,'Pagamento inválido.');
  const id=paymentId.toLowerCase();
  try {
    const {data,error}=await c.db.from('payments').select(legacyPaymentFields).eq('divvyid',c.divvyId).eq('id',id).maybeSingle();
    if (error) return unavailableLegacyPayment();
    if (data===null) return settlementFailure(404,'Pagamento não encontrado.');
    if (!validLegacyPayment(data,c.divvyId,id)) return unavailableLegacyPayment();
    return NextResponse.json({ok:true,payment:data},noStore);
  } catch { return unavailableLegacyPayment(); }
}

export const DELETE=unsupportedLegacyPayment;
