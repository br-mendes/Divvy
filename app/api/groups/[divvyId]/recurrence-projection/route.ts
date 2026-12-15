import { NextResponse } from 'next/server';
import { expenseClient } from '@/lib/supabase/server';
import { failure } from '@/app/api/_utils/expenses';
import { uuid } from '@/lib/recurrence';
import { recurrenceProjection } from '@/lib/recurrenceProjection';

export const dynamic = 'force-dynamic';

export async function GET(_:Request,ctx:{params:Promise<{divvyId:string}>}) {
  const db=await expenseClient();
  const {data:{user}}=await db.auth.getUser();
  if (!user) return failure(401,'Entre novamente.');
  if (process.env.DIVVY_RECURRING_RULES_ENABLED!=='1') return failure(404,'Previsão de recorrências não habilitada.');
  const {divvyId}=await ctx.params;
  if (!uuid(divvyId)) return failure(400,'Grupo inválido.');
  const {data,error,count}=await db.rpc('divvy_project_recurrences',{p_group:divvyId,p_closed:true},{count:'exact'});
  if (error?.code==='42501') return failure(403,'Previsão disponível apenas para integrantes do grupo.');
  if (error || !Array.isArray(data) || data.length!==count) return failure(503,'Não foi possível consultar a previsão completa.');
  const projection=recurrenceProjection(data);
  if (!projection) return failure(503,'Não foi possível conferir os valores da previsão.');
  return NextResponse.json({ok:true,rows:projection},{headers:{'Cache-Control':'private, no-store'}});
}
