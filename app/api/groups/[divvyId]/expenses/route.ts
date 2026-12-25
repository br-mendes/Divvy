import { failure, writeExpense } from '@/app/api/_utils/expenses';
import { NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { readGroupPeriodQuery } from '@/lib/groupPeriod';

export const dynamic='force-dynamic';
type Context={params:Promise<{divvyId:string}>};

export async function GET(req: Request,ctx: Context) {
  const db=await createSupabaseServerClient();
  const {data:{user},error:authError}=await db.auth.getUser();
  if (authError || !user) return NextResponse.json({ok:false,code:'UNAUTHENTICATED',message:'Entre novamente.'},
    {status:401,headers:{'Cache-Control':'no-store'}});
  const {divvyId}=await ctx.params;
  const {from,to,issue}=readGroupPeriodQuery(new URL(req.url).searchParams);
  if (issue) return failure(400,issue);
  // Exclusive next civil day includes all times on the selected final day
  // for DATE and legacy timestamp without timezone. No guessed timezone.
  let endExclusive: string | null = null;
  if (to) {
    const next = new Date(to+'T00:00:00Z');
    next.setUTCDate(next.getUTCDate()+1);
    endExclusive=to==='9999-12-31'?'10000-01-01':next.toISOString().slice(0,10);
  }
  const member=await db.from('divvy_members').select('user_id').eq('divvy_id',divvyId).eq('user_id',user.id).maybeSingle();
  if (member.error) return failure(503,'Não foi possível verificar o acesso ao grupo.');
  if (!member.data) return failure(403,'Operação não permitida.');

  // Preserve the old column variants, but fall back only for a missing column.
  // A provider row cap, incorrect scope or missing exact count is not success.
  const candidates=[
    {group:'divvyid',created:'createdat',description:'description'},
    {group:'divvy_id',created:'created_at',description:'description'},
    {group:'divvyid',created:'createdat',description:'title'},
    {group:'divvy_id',created:'created_at',description:'title'}
  ] as const;
  for (const c of candidates) {
    let q=db.from('expenses').select(
      `id,${c.group},paidbyuserid,amount,category,${c.description},date,${c.created},locked`,
      {count:'exact'}).eq(c.group,divvyId).order('date',{ascending:false,nullsFirst:false}).order('id');
    if (from) q=q.gte('date',from);
    if (endExclusive) q=q.lt('date',endExclusive);
    const {data,error,count}=await q;
    if (error) {
      if (error.code==='42703' || error.code==='PGRST204') continue;
      return failure(503,'Não foi possível carregar as despesas.');
    }
    if (!Array.isArray(data) || !Number.isSafeInteger(count) || count!==data.length)
      return failure(503,'A lista de despesas está incompleta. Ajuste o período e tente novamente.');
    const seen=new Set<string>();
    const rows=[];
    for (const r of data as Record<string,unknown>[]) {
      if (!r || typeof r.id!=='string' || !r.id || seen.has(r.id.toLowerCase()) || r[c.group]!==divvyId)
        return failure(503,'Não foi possível confirmar a lista de despesas.');
      seen.add(r.id.toLowerCase());
      rows.push({id:r.id,divvyId:r[c.group],paidByUserId:r.paidbyuserid??null,
        amount:r.amount??null,category:r.category??null,description:r[c.description]??'',
        date:r.date??null,createdAt:r[c.created]??null,locked:r.locked??null});
    }
    return NextResponse.json({ok:true,divvyId,expenses:rows},{headers:{'Cache-Control':'private, no-store'}});
  }
  return failure(503,'Não foi possível carregar as despesas.');
}

export async function POST(req:Request,ctx:Context) {
  return writeExpense(req,(await ctx.params).divvyId,null);
}
