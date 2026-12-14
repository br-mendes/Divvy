import { NextResponse } from 'next/server';
import { failure } from '@/app/api/_utils/expenses';
import { calendarDate, todayInBrasilia, uuid } from '@/lib/recurrence';
import { hundredths } from '@/lib/splits';
import { historyAfter, makeHistoryCursor, parseHistoryFilter } from '@/lib/settlementHistory';
import { expenseClient } from '@/lib/supabase/server';

type Context = { params: Promise<{divvyId:string}> };
const fields='id,from_user_id,to_user_id,amount_cents,paid_on,status,created_at,decided_at,decided_by';
const noStore={headers:{'Cache-Control':'private, no-store'}};
function problem(code?: string) {
  if (code==='42P01' || code==='PGRST205') return failure(503,'O registro de acertos ainda não está disponível.');
  if (code==='42501') return failure(403,'Ação não permitida neste grupo ou para este acerto.');
  if (code==='23514'||code?.startsWith('22')) return failure(400,'Confira o valor, a data e o destinatário.');
  return failure(500,'Não foi possível concluir o registro do acerto.');
}
async function context(ctx: Context) {
  if (process.env.DIVVY_SETTLEMENT_LEDGER_ENABLED!=='1') return {response:failure(404,'Registro de acertos não habilitado.')} as const;
  const {divvyId}=await ctx.params;
  if (!uuid(divvyId)) return {response:failure(400,'Grupo inválido.')} as const;
  const db=await expenseClient();
  const {data:{user}}=await db.auth.getUser();
  if (!user) return {response:failure(401,'Entre novamente.')} as const;
  const member=await db.from('divvy_members').select('user_id').eq('divvy_id',divvyId).eq('user_id',user.id).maybeSingle();
  if (member.error) return {response:problem(member.error.code)} as const;
  if (!member.data) return {response:failure(403,'Acesso restrito aos integrantes do grupo.')} as const;
  return {db,divvyId,userId:user.id} as const;
}
async function payload(req: Request): Promise<Record<string,unknown>|null> {
  const b=await req.json().catch(()=>null);
  return b&&typeof b==='object'&&!Array.isArray(b)?b:null;
}
export async function GET(req: Request, ctx: Context) {
  const c=await context(ctx);
  if (c.response) return c.response;
  const filter=parseHistoryFilter(new URL(req.url).searchParams);
  if (!filter) return failure(400,'Filtro ou página do histórico inválido.');
  const size=25;
  let query=c.db.from('divvy_settlement_payments').select(fields)
    .eq('group_id',c.divvyId).order('created_at',{ascending:false}).order('id',{ascending:true}).limit(size+1);
  if (filter.view==='awaiting_me') query=query.eq('status','pending').eq('to_user_id',c.userId);
  else if (filter.view!=='all') query=query.eq('status',filter.view);
  if (filter.cursor) query=query.or(historyAfter(filter.cursor));
  const {data,error}=await query;
  if (error) return problem(error.code);
  const records=data.slice(0,size);
  const nextCursor=data.length>size?makeHistoryCursor(records[records.length-1]):null;
  if (data.length>size&&!nextCursor) return failure(503,'Não foi possível preparar a próxima página.');
  return NextResponse.json({records,nextCursor,currentUser:c.userId,today:todayInBrasilia()},noStore);
}
export async function POST(req: Request, ctx: Context) {
  const c=await context(ctx);
  if (c.response) return c.response;
  const b=await payload(req);
  if (!b) return failure(400,'Dados inválidos.');
  const amount=hundredths(b.amount);
  if (!amount||amount>999999999999||!uuid(b.recipient)||!uuid(b.requestId)
    ||!calendarDate(b.paidOn)||b.paidOn>todayInBrasilia()||b.recipient.toLowerCase()===c.userId.toLowerCase()) {
    return failure(400,'Informe um destinatário diferente, valor em reais e data de pagamento não futura.');
  }
  const recipient=b.recipient.toLowerCase(),requestId=b.requestId.toLowerCase();
  const {data,error}=await c.db.from('divvy_settlement_payments').insert({
    group_id:c.divvyId,to_user_id:recipient,amount_cents:amount,paid_on:b.paidOn,request_id:requestId,
  }).select(fields).single();
  if (!error) return NextResponse.json({record:data},{...noStore,status:201});
  if (error.code!=='23505') return problem(error.code);
  const prior=await c.db.from('divvy_settlement_payments').select(fields)
    .eq('group_id',c.divvyId).eq('from_user_id',c.userId).eq('request_id',requestId).maybeSingle();
  if (prior.error) return problem(prior.error.code);
  const prev=prior.data;
  if (!prev||prev.to_user_id!==recipient||prev.amount_cents!==amount||prev.paid_on!==b.paidOn) {
    return failure(409,'Já existe um registro diferente para essa tentativa. Atualize a lista.');
  }
  return NextResponse.json({record:prev},noStore);
}
export async function PATCH(req: Request, ctx: Context) {
  const c=await context(ctx);
  if (c.response) return c.response;
  const b=await payload(req);
  if (!b||!uuid(b.id)||(b.status!=='confirmed'&&b.status!=='rejected'&&b.status!=='withdrawn')) {
    return failure(400,'Decisão inválida.');
  }
  const {data,error}=await c.db.from('divvy_settlement_payments').update({status:b.status})
    .eq('group_id',c.divvyId).eq('id',b.id).eq('status','pending').select(fields).maybeSingle();
  if (error) return problem(error.code);
  if (!data) return failure(409,'Esse acerto não está disponível para decisão. Atualize a lista.');
  return NextResponse.json({record:data},noStore);
}
