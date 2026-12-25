import { NextResponse } from 'next/server';
import { requireUser } from '@/app/api/_utils/supabase';
import { getGroupRow, requireMemberOrCreator } from '@/app/api/_utils/divvy';

export const dynamic = 'force-dynamic';
const headers={'Cache-Control':'private, no-store'};
const failure=(status:number,message:string)=>NextResponse.json({ok:false,message,error:message},{status,headers});

export async function POST(req: Request) {
  try {
    const auth = await requireUser();
    if (auth.error) return auth.error.status===401
      ? failure(401,'Entre novamente.') : failure(503,'Não foi possível confirmar a sessão.');
    const { supabase, user } = auth;
    const body = await req.json().catch(()=>null);
    const divvyId = String(body?.divvyId ?? body?.id ?? '').trim().toLowerCase();
    if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(divvyId) || divvyId.length!==36) return failure(400,'Grupo inválido.');
    const perm = await requireMemberOrCreator(supabase, divvyId, user.id);
    if (!perm.ok) {
      if (perm.error.status===403) return failure(403,'Acesso não permitido.');
      if (perm.error.status===404) return failure(404,'Grupo não encontrado.');
      return failure(503,'Não foi possível confirmar o acesso ao grupo.');
    }
    const g = await getGroupRow(supabase, divvyId);
    if (!g.ok) return g.status===404 ? failure(404,'Grupo não encontrado.') : failure(503,'Não foi possível consultar o grupo.');
    const payloads = [
      { archivesuggested: false, archivesuggestedat: null },
      { archive_suggested: false, archive_suggested_at: null },
    ];
    for (const p of payloads) {
      const { data, error } = await supabase.from(g.shape.table).update(p).eq('id', divvyId).select('*').maybeSingle();
      if (!error) {
        if (!data) return failure(409,'A sugestão não foi alterada. Consulte o grupo novamente.');
        if (data.id!==divvyId || !Object.entries(p).every(([k,v])=>data[k]===v)) {
          return failure(503,'Não foi possível confirmar a alteração da sugestão.');
        }
        return NextResponse.json({ok:true,group:data},{headers});
      }
      if (error.code==='55P03') return failure(409,'O grupo está sendo atualizado. Tente novamente após consultar o grupo.');
      if (error.code==='42501') return failure(403,'Alteração não permitida.');
      // Only an explicit missing-column error proves that the write could
      // not have run; do not retry an ambiguous mutation on alternate columns.
      if (error.code!=='42703' && error.code!=='PGRST204') break;
    }
    return failure(503,'Não foi possível confirmar a alteração da sugestão.');
  } catch {
    return failure(503,'Não foi possível confirmar a alteração da sugestão.');
  }
}
