import { NextResponse } from 'next/server';
import { expenseClient } from '@/lib/supabase/server';
import { failure } from '@/app/api/_utils/expenses';
import { todayInBrasilia, uuid } from '@/lib/recurrence';
import { asSafeCents, parseMonthlyObligations } from '@/lib/dashboardMonthlyObligations';

export const dynamic = 'force-dynamic';

export async function GET() {
  const db = await expenseClient();
  const {data:{user}} = await db.auth.getUser();
  if (!user) return failure(401,'Entre novamente.');
  if (process.env.DIVVY_RECURRING_RULES_ENABLED!=='1' || process.env.DIVVY_SETTLEMENT_LEDGER_ENABLED!=='1')
    return failure(404,'Resumo mensal não habilitado.');
  const month = todayInBrasilia().slice(0,7);
  const {data,error,count}=await db.rpc('divvy_dashboard_obligations',{p_month:month+'-01'},{count:'exact'});
  if (error || !Array.isArray(data) || data.length!==count) return failure(503,'Não foi possível consultar todos os grupos. Tente novamente.');
  const groups=data.map(row=>({id:row.group_id,name:row.group_name,
    bookedDebtCents:asSafeCents(row.booked_debt_cents),projectedRecurrenceCents:asSafeCents(row.projected_cents)}));
  if (groups.some(g=>!uuid(g.id)) || parseMonthlyObligations({ok:true,month,groups}).kind!=='ready')
    return failure(409,'Há valores pendentes de conferência em pelo menos um grupo.');
  return NextResponse.json({ok:true,month,groups},{headers:{'Cache-Control':'private, no-store'}});
}
