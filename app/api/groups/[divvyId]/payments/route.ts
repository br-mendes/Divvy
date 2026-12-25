import { NextResponse } from 'next/server';
import { noStore, settlementFailure } from '@/app/api/_utils/settlements';
import { legacyPaymentAccess, legacyPaymentFields, unavailableLegacyPayment, unsupportedLegacyPayment, validLegacyPayment } from '@/app/api/_utils/legacy-payments';
import { calendarDate } from '@/lib/recurrence';

export const dynamic = 'force-dynamic';

export async function GET(req: Request, ctx: { params: Promise<{ divvyId: string }> }) {
  const c=await legacyPaymentAccess((await ctx.params).divvyId);
  if (c.response) return c.response;
  const params=new URL(req.url).searchParams;
  const from=params.get('from'),to=params.get('to');
  if (params.getAll('from').length>1||params.getAll('to').length>1
    || from!==null&&!calendarDate(from)||to!==null&&!calendarDate(to)||from&&to&&from>to) {
    return settlementFailure(400,'Confira as datas do histórico.');
  }
  try {
    let query=c.db.from('payments').select(legacyPaymentFields,{count:'exact'}).eq('divvyid',c.divvyId);
    if (from) query=query.gte('paid_at',from);
    if (to) query=query.lte('paid_at',to);
    const {data,error,count}=await query.order('paid_at',{ascending:false}).order('id',{ascending:true}).limit(1000);
    if (error||!Array.isArray(data)||count!==data.length||data.length>1000
      || !data.every(row=>validLegacyPayment(row,c.divvyId))||new Set(data.map(row=>row.id)).size!==data.length) return unavailableLegacyPayment();
    return NextResponse.json({ok:true,divvyId:c.divvyId,payments:data,source:{table:'payments',divvyCol:'divvyid',paidAtCol:'paid_at'}},noStore);
  } catch { return unavailableLegacyPayment(); }
}

export const POST=unsupportedLegacyPayment;
