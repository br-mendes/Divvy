import { NextResponse } from 'next/server';
import { uuid } from '@/lib/recurrence';
import { expenseClient } from '@/lib/supabase/server';

export const noStore = {headers:{'Cache-Control':'private, no-store'}};
export const settlementFailure = (status:number,message:string) =>
  NextResponse.json({ok:false,message,error:message},{status,...noStore});

export function settlementProblem(code?:string) {
  if (code==='42501') return settlementFailure(403,'Ação não permitida neste grupo ou para este acerto.');
  if (code==='23514'||code?.startsWith('22')) return settlementFailure(400,'Confira o valor, a data e o destinatário.');
  if (code==='55P03'||code==='P0001') return settlementFailure(409,'O grupo ou o acerto mudou. Atualize o histórico.');
  return settlementFailure(503,'Não foi possível confirmar os registros de pagamentos.');
}

export async function settlementAccess(divvyId:string) {
  if (!uuid(divvyId)) return {response:settlementFailure(400,'Grupo inválido.')} as const;
  divvyId=divvyId.toLowerCase();
  try {
    const db=await expenseClient();
    const {data,error}=await db.auth.getUser();
    const userId=data?.user?.id;
    if (error||!uuid(userId)) return {response:settlementFailure(401,'Entre novamente.')} as const;
    const member=await db.from('divvy_members').select('divvy_id,user_id').eq('divvy_id',divvyId).eq('user_id',userId).maybeSingle();
    if (member.error) return {response:settlementProblem(member.error.code)} as const;
    if (!member.data) return {response:settlementFailure(403,'Acesso restrito aos integrantes do grupo.')} as const;
    if (member.data.divvy_id!==divvyId||member.data.user_id!==userId) {
      return {response:settlementFailure(503,'Não foi possível confirmar o vínculo com o grupo.')} as const;
    }
    return {db,divvyId,userId} as const;
  } catch {
    return {response:settlementProblem()} as const;
  }
}
