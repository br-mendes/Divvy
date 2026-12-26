import { NextResponse } from 'next/server';
import { catalogAccess, catalogLimit, catalogUnavailable, exactCatalogRows, privateHeaders } from '@/app/api/_utils/catalogAccess';
import { verifiedPeriodHistory } from '@/lib/periodHistoryRead';

export const dynamic = 'force-dynamic';

export async function GET(_req: Request, ctx: { params: Promise<{ divvyId: string }> }) {
  try {
    const {divvyId}=await ctx.params;
    const auth=await catalogAccess(divvyId);
    if (auth.error) return auth.error;
    const {supabase,group}=auth;
    // The guarded and write-authoritative canonical period table; no legacy
    // alternate can establish the state of locks in this relation.
    const {data,count,error}=await supabase.from('divvy_periods')
      .select('id,divvyid,period_from,period_to,status,closed_at,reopened_at,createdat',{count:'exact'})
      .eq('divvyid',group).order('closed_at',{ascending:false})
      .order('createdat',{ascending:false}).order('id',{ascending:false}).limit(catalogLimit);
    if (error || !exactCatalogRows(data,count)) return catalogUnavailable();
    const verified=verifiedPeriodHistory({ok:true,divvyId,periods:data},group);
    if (verified.kind!=='ready' || data.some(row=>row.divvyid?.toLowerCase()!==group)) return catalogUnavailable();
    const periods=verified.rows.map(row=>({...row,divvyid:group}));
    return NextResponse.json({ok:true,divvyId,periods,source:{table:'divvy_periods',divvyCol:'divvyid'}},{headers:privateHeaders});
  } catch { return catalogUnavailable(); }
}
