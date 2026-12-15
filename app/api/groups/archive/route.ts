import { NextResponse } from 'next/server';
import { requireUser } from '@/app/api/_utils/supabase';
import { uuid } from '@/lib/recurrence';
import { archiveFailure, confirmedGroupClosure } from '@/lib/groupClosure';

export const dynamic = 'force-dynamic';

const response=(status:number,error:string)=>NextResponse.json({ok:false,error},{status,headers:{'Cache-Control':'private, no-store'}});

export async function POST(req: Request) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  if (process.env.DIVVY_RECURRING_RULES_ENABLED!=='1') return response(503,'Conclusão com conferência ainda não habilitada.');
  const { supabase, user } = auth;
  const body = await req.json().catch(()=>null);
  const raw = body?.divvyId ?? body?.id;
  if (!uuid(raw)) return response(400,'Grupo inválido.');
  const divvyId=raw.toLowerCase();

  const {data,error}=await supabase.rpc('divvy_close_group',{p_group:divvyId}).maybeSingle();
  if (error) { const fail=archiveFailure(error.code); return response(fail.status,fail.message); }
  if (!confirmedGroupClosure(data,divvyId)) return response(409,'Conclusão não confirmada. Recarregue os dados do grupo.');
  return NextResponse.json({ok:true,group:data},{headers:{'Cache-Control':'private, no-store'}});
}
