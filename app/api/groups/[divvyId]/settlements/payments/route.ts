import { NextResponse } from 'next/server';
import { noStore, settlementFailure as failure, settlementProblem as problem, settlementAccess } from '@/app/api/_utils/settlements';
import { calendarDate, todayInBrasilia, uuid } from '@/lib/recurrence';
import { hundredths } from '@/lib/splits';
import { historyAfter, makeHistoryCursor, parseHistoryFilter, historyRowAfter } from '@/lib/settlementHistory';
import { readSettlementLedgerRow, settlementRecord } from '@/lib/settlementListing';

type Context = { params: Promise<{divvyId:string}> };
const fields='id,group_id,from_user_id,to_user_id,amount_cents,paid_on,status,created_at,decided_at,decided_by';
const mutationFields=`${fields},request_id` as const;

async function context(ctx: Context) {
  if (process.env.DIVVY_SETTLEMENT_LEDGER_ENABLED!=='1') return {response:failure(404,'Registro de acertos não habilitado.')} as const;
  return settlementAccess((await ctx.params).divvyId);
}
async function payload(req: Request): Promise<Record<string,unknown>|null> {
  const b=await req.json().catch(()=>null);
  return b&&typeof b==='object'&&!Array.isArray(b)?b:null;
}

export async function GET(req: Request, ctx: Context) {
  const c=await context(ctx);
  if (c.response) return c.response;
  const params=new URL(req.url).searchParams;
  if (params.has('requestId')) {
    const id=params.get('requestId');
    if (!uuid(id)||params.getAll('requestId').length!==1||params.has('view')||params.has('after')) return failure(400,'Tentativa inválida.');
    const requestId=id.toLowerCase();
    try {
      const result=await c.db.from('divvy_settlement_payments').select(mutationFields)
        .eq('group_id',c.divvyId).eq('from_user_id',c.userId).eq('request_id',requestId).maybeSingle();
      if (result.error) return problem(result.error.code);
      const scope={requestId,groupId:c.divvyId,currentUser:c.userId};
      if (result.data===null) return NextResponse.json({record:null,...scope},noStore);
      const row=readSettlementLedgerRow(result.data,c.divvyId);
      if (!row||row.from_user_id!==c.userId||result.data.request_id!==requestId) return problem();
      return NextResponse.json({record:settlementRecord(row),...scope},noStore);
    } catch { return problem(); }
  }
  const filter=parseHistoryFilter(params);
  if (!filter) return failure(400,'Filtro ou página do histórico inválido.');
  const size=25;
  try {
    let query=c.db.from('divvy_settlement_payments').select(fields,{count:'exact'})
      .eq('group_id',c.divvyId).order('created_at',{ascending:false}).order('id',{ascending:true}).limit(size+1);
    if (filter.view==='awaiting_me') query=query.eq('status','pending').eq('to_user_id',c.userId);
    else if (filter.view!=='all') query=query.eq('status',filter.view);
    if (filter.cursor) query=query.or(historyAfter(filter.cursor));
    const {data,error,count}=await query;
    if (error) return problem(error.code);
    if (!Number.isSafeInteger(count)||count===null||count<0||!Array.isArray(data)||data.length!==Math.min(count,size+1)) return problem();
    const rows=data.map(row=>readSettlementLedgerRow(row,c.divvyId));
    if (!rows.every(row=>row!==null)||new Set(rows.map(row=>row.id)).size!==rows.length) return problem();
    for (let i=0;i<rows.length;i++) {
      const row=rows[i];
      if (filter.view==='awaiting_me' && (row.status!=='pending'||row.to_user_id!==c.userId)
        || filter.view!=='all'&&filter.view!=='awaiting_me'&&row.status!==filter.view
        || filter.cursor&&!historyRowAfter(row,filter.cursor)
        || i>0&&!historyRowAfter(row,rows[i-1])) return problem();
    }
    const records=rows.slice(0,size).map(settlementRecord);
    const nextCursor=count>size?makeHistoryCursor(rows[size-1]):null;
    if (count>size&&!nextCursor) return problem();
    return NextResponse.json({records,nextCursor,groupId:c.divvyId,currentUser:c.userId,today:todayInBrasilia()},noStore);
  } catch { return problem(); }
}

export async function POST(req: Request, ctx: Context) {
  const c=await context(ctx);
  if (c.response) return c.response;
  const b=await payload(req);
  if (!b) return failure(400,'Dados inválidos.');
  if (!uuid(b.actorId)||b.actorId.toLowerCase()!==c.userId) return failure(403,'A identidade da sessão mudou. Confira o histórico.');
  const amount=hundredths(b.amount);
  if (!amount||amount>999999999999||!uuid(b.recipient)||!uuid(b.requestId)
    ||!calendarDate(b.paidOn)||b.paidOn>todayInBrasilia()||b.recipient.toLowerCase()===c.userId) {
    return failure(400,'Informe um destinatário diferente, valor em reais e data de pagamento não futura.');
  }
  const recipient=b.recipient.toLowerCase(),requestId=b.requestId.toLowerCase();
  const matches=(row:{to_user_id:string;amount_cents:number;paid_on:string})=>row.to_user_id===recipient&&row.amount_cents===amount&&row.paid_on===b.paidOn;
  try {
    const {data,error}=await c.db.from('divvy_settlement_payments').insert({
      group_id:c.divvyId,to_user_id:recipient,amount_cents:amount,paid_on:b.paidOn,request_id:requestId,
    }).select(mutationFields).single();
    if (!error) {
      const row=readSettlementLedgerRow(data,c.divvyId);
      if (!row||data?.request_id!==requestId||row.from_user_id!==c.userId||row.status!=='pending'||!matches(row)) return problem();
      return NextResponse.json({record:settlementRecord(row),requestId,groupId:c.divvyId,currentUser:c.userId},{...noStore,status:201});
    }
    if (error.code!=='23505') return problem(error.code);
    const prior=await c.db.from('divvy_settlement_payments').select(mutationFields)
      .eq('group_id',c.divvyId).eq('from_user_id',c.userId).eq('request_id',requestId).maybeSingle();
    if (prior.error) return problem(prior.error.code);
    if (!prior.data) return failure(409,'Não foi possível localizar a tentativa anterior. Confira o histórico.');
    const row=readSettlementLedgerRow(prior.data,c.divvyId);
    if (!row||prior.data.request_id!==requestId||row.from_user_id!==c.userId) return problem();
    if (!matches(row)) return failure(409,'Já existe um registro diferente para essa tentativa. Atualize a lista.');
    return NextResponse.json({record:settlementRecord(row),requestId,groupId:c.divvyId,currentUser:c.userId},noStore);
  } catch { return problem(); }
}

export async function PATCH(req: Request, ctx: Context) {
  const c=await context(ctx);
  if (c.response) return c.response;
  const b=await payload(req);
  if (!b||!uuid(b.id)||(b.status!=='confirmed'&&b.status!=='rejected'&&b.status!=='withdrawn')) return failure(400,'Decisão inválida.');
  if (!uuid(b.actorId)||b.actorId.toLowerCase()!==c.userId) return failure(403,'A identidade da sessão mudou. Confira o histórico.');
  const id=b.id.toLowerCase(),status=b.status;
  try {
    const actorColumn=status==='withdrawn'?'from_user_id':'to_user_id';
    const {data,error}=await c.db.from('divvy_settlement_payments').update({status})
      .eq('group_id',c.divvyId).eq('id',id).eq('status','pending').eq(actorColumn,c.userId).select(fields).maybeSingle();
    if (error) return problem(error.code);
    if (!data) return failure(409,'Esse acerto não está disponível para decisão. Atualize a lista.');
    const row=readSettlementLedgerRow(data,c.divvyId);
    if (!row||row.id!==id||row.status!==status||row[actorColumn]!==c.userId||row.decided_by!==c.userId) return problem();
    return NextResponse.json({record:settlementRecord(row),groupId:c.divvyId,currentUser:c.userId},noStore);
  } catch { return problem(); }
}
