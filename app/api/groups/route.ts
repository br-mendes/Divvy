import { NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';
const selection = 'id,name,type,creatorid,createdat,isarchived,endedat,description';
const uuid = (value: unknown): value is string =>
  typeof value === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
const sameId = (value: unknown, expected: string) => uuid(value) && value.toLowerCase() === expected.toLowerCase();
const failure = (status: number, code: string, message: string) =>
  NextResponse.json({ok:false,code,message},{status,headers:{'Cache-Control':'no-store'}});
const signedOut = () => failure(401,'UNAUTHENTICATED','Entre novamente.');
const incomplete = (message: string) => failure(503,'DB_ERROR',message);
const unconfirmed = () => incomplete('Não foi possível confirmar a criação. Confira a lista de grupos antes de tentar novamente.');
const privateHeaders = {'Cache-Control':'private, no-store'};

export async function GET() {
  const supabase = await createSupabaseServerClient();
  const {data:{user},error:userError}=await supabase.auth.getUser();
  if (userError || !user) return signedOut();

  const {data:memberships,error:memError,count:membershipCount}=await supabase
    .from('divvy_members').select('divvy_id,user_id',{count:'exact'}).eq('user_id',user.id);
  if (memError || !Array.isArray(memberships) || !Number.isSafeInteger(membershipCount) || memberships.length!==membershipCount)
    return incomplete('Não foi possível consultar todos os vínculos do grupo.');

  const expected=new Set<string>();
  for (const member of memberships as Record<string,unknown>[]) {
    if (!member || !uuid(member.divvy_id) || !sameId(member.user_id,user.id) || expected.has(member.divvy_id.toLowerCase()))
      return incomplete('Não foi possível confirmar os vínculos do grupo.');
    expected.add(member.divvy_id.toLowerCase());
  }
  if (!expected.size) return NextResponse.json({ok:true,groups:[]},{headers:privateHeaders});

  const {data:groups,error:groupsError,count:groupCount}=await supabase
    .from('divvies').select(selection,{count:'exact'}).in('id',[...expected]).order('createdat',{ascending:false});
  if (groupsError || !Array.isArray(groups) || groupCount!==expected.size || groups.length!==expected.size)
    return incomplete('Não foi possível consultar a lista completa de grupos.');

  // Each expected membership appears exactly once; no foreign row is
  // returned even when the provider replies with an equal-sized page.
  for (const group of groups as Record<string,unknown>[]) {
    if (!group || !uuid(group.id) || !expected.delete(group.id.toLowerCase()) || typeof group.name!=='string')
      return incomplete('Não foi possível confirmar a lista de grupos.');
  }
  return NextResponse.json({ok:true,groups},{headers:privateHeaders});
}

export async function POST(req: Request) {
  const supabase=await createSupabaseServerClient();
  const {data:{user},error:userError}=await supabase.auth.getUser();
  if (userError || !user) return signedOut();

  const body=await req.json().catch(()=>null);
  if (!body || typeof body!=='object' || Array.isArray(body)) return failure(400,'VALIDATION','Informe os dados do novo grupo.');
  const recurringRules=process.env.DIVVY_RECURRING_RULES_ENABLED==='1';
  if (recurringRules && body.is_fixed!==undefined && typeof body.is_fixed!=='boolean')
    return failure(400,'VALIDATION','Informe se o grupo é fixo.');
  const nameInput=body.name ?? body.title ?? 'Novo grupo';
  const typeInput=body.type ?? body.kind ?? 'trip';
  if (typeof nameInput!=='string' || typeof typeInput!=='string' ||
      (body.description!=null && typeof body.description!=='string'))
    return failure(400,'VALIDATION','Confira o nome, o tipo e a descrição do grupo.');
  const name=nameInput.trim() || 'Novo grupo';
  const type=typeInput.trim() || 'trip';
  const description=typeof body.description==='string'?body.description.trim():null;
  const fixed=recurringRules && body.is_fixed!==undefined ? body.is_fixed : undefined;
  const payload={name,type,creatorid:user.id,description,...(fixed!==undefined?{is_fixed:fixed}:{})};

  try {
    // The reviewed database trigger commits both owner records with the group.
    const {data:divvy,error:divvyError}=await (supabase as any).from('divvies').insert(payload)
      .select(selection+(fixed!==undefined?',is_fixed':'')).maybeSingle();
    if (divvyError || !divvy || !uuid(divvy.id) || !sameId(divvy.creatorid,user.id) ||
        divvy.name!==name || divvy.type!==type || divvy.description!==description ||
        divvy.isarchived!==false || divvy.endedat!==null || (fixed!==undefined && divvy.is_fixed!==fixed)) {
      return unconfirmed();
    }
    return NextResponse.json({ok:true,group:divvy},{status:201,headers:privateHeaders});
  } catch {
    // No automatic write retry: the first request may have committed.
    return unconfirmed();
  }
}
