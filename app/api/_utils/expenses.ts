import { NextResponse } from 'next/server';
import { hundredths, prepareSplits } from '@/lib/splits';
import { expenseClient } from '@/lib/supabase/server';
import { isExpenseRequestKey } from '@/lib/expenseCreateAttempt';
import { expenseRevisionFromTag, expenseRevisionTag } from '@/lib/expenseRevision';

export const failure = (status: number, message: string) =>
  NextResponse.json({ ok: false, message, error: message }, { status, headers: {'Cache-Control': 'no-store'} });

const staleMessage = 'A despesa mudou. Confira a versão atual antes de tentar novamente.';
const unavailableMessage = 'Não foi possível recuperar uma versão completa da despesa. Tente novamente.';
type Db = Awaited<ReturnType<typeof expenseClient>>;

function object(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown> : null;
}

function sameId(value: unknown, expected: string) {
  return typeof value === 'string' && value.toLowerCase() === expected.toLowerCase();
}

async function readSnapshot(db: Db, group: string, id: string) {
  const {data, error} = await db.rpc('divvy_read_expense_edit', {p_group:group,p_expense:id});
  if (error) return {response: failure(error.code === '42501' ? 403 : error.code?.startsWith('22') ? 400 : 503, unavailableMessage)} as const;
  if (data === null) return {response: failure(404, 'Despesa não encontrada.')} as const;
  const row = object(data);
  const expense = object(row?.expense);
  const etag = expenseRevisionTag(expense?.revision);
  if (!row || !expense || !sameId(expense.id,id) || !sameId(expense.divvyid,group) || !etag ||
      !Array.isArray(row.splits) || !Number.isSafeInteger(row.count) || row.count !== row.splits.length ||
      row.splits.length > 1000 ||
      !(expense.locked === true || expense.locked === false || expense.locked === null)) {
    return {response:failure(503,unavailableMessage)} as const;
  }
  const splits = [];
  const seen = new Set<string>();
  for (const entry of row.splits) {
    const split = object(entry);
    const userid = split?.userid;
    if (typeof userid !== 'string' || !userid || seen.has(userid.toLowerCase()))
      return {response:failure(503,unavailableMessage)} as const;
    const amount_cents = hundredths(split?.amount);
    if (amount_cents === null) return {response:failure(409,'Revise a precisão dos valores antigos.')} as const;
    seen.add(userid.toLowerCase());
    splits.push({userid,amount_cents});
  }
  return {expense, splits, etag} as const;
}

export async function readExpense(group: string, id: string, splitsOnly = false) {
  const db = await expenseClient();
  const {data:{user}} = await db.auth.getUser();
  if (!user) return failure(401,'Entre novamente.');
  const snapshot = await readSnapshot(db,group,id);
  if ('response' in snapshot) return snapshot.response!;
  const {expense,splits,etag}=snapshot;
  return NextResponse.json(splitsOnly
    ? {ok:true,divvyId:group,expenseId:id,splits}
    : {ok:true,expense,splits,authMode:'cookie',userId:user.id},
    {headers:{ETag:etag,'Cache-Control':'private, no-store'}});
}

export async function writeExpense(req: Request, group: string, id: string | null, splitsOnly = false) {
  const db = await expenseClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user) return failure(401, 'Entre novamente.');
  const match = req.headers.get('If-Match');
  const revision = expenseRevisionFromTag(match);
  if (id && match === null) return failure(428, 'Consulte a versão atual da despesa antes de editar.');
  if (id && !revision) return failure(400, 'Versão da despesa inválida.');
  const requestKey = id === null ? req.headers.get('Idempotency-Key') : null;
  if (requestKey !== null && !isExpenseRequestKey(requestKey)) {
    return failure(400, 'Identificador da tentativa inválido.');
  }
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) return failure(400, 'Dados inválidos.');
  let cents = hundredths(body.amount);
  if (id && (splitsOnly || body.amount === undefined)) {
    const snapshot = await readSnapshot(db,group,id);
    if ('response' in snapshot) return snapshot.response!;
    if (snapshot.etag !== match) return failure(409,staleMessage);
    if (snapshot.expense.locked !== false) return failure(409,'Despesa ou período bloqueado.');
    cents = hundredths(snapshot.expense.amount);
  }
  if (!cents) return failure(400, 'Informe um valor positivo com até duas casas decimais.');
  const fields: Record<string, string | number> = {};
  if (!splitsOnly) {
    fields.cents = cents;
    for (const [key, value] of Object.entries({
      date: body.date, category: body.category, description: body.description ?? body.title,
      payer: body.paidByUserId ?? body.paidbyuserid ?? body.paid_by_user_id,
    })) {
      if (value === undefined && (id || key === 'payer')) continue;
      if (typeof value !== 'string' || !value.trim()) return failure(400, 'Preencha os campos obrigatórios.');
      fields[key] = value.trim();
    }
  }
  const splits = Array.isArray(body.splits) ? body.splits.map((row: Record<string, unknown> | null) => ({
    userid: row?.userid ?? row?.userId ?? row?.participantuserid ?? row?.participantUserId,
    amount_cents: row?.amountCents ?? row?.amount_cents ?? hundredths(row?.amountowed ?? row?.amountOwed ?? row?.amount),
  })) : [];
  const rows = prepareSplits(cents, { mode: body.mode, userIds: body.userIds, splits });
  if (!rows) return failure(400, 'Informe uma divisão completa com o total exato.');
  const payload = { p_group: group, p_fields: fields, p_splits: rows };
  const { data, error } = id
    ? await db.rpc('divvy_update_expense_revision', { ...payload, p_expense:id, p_revision:revision! })
    : requestKey === null
      ? await db.rpc('divvy_save_expense', { ...payload, p_expense: null })
      : await db.rpc('divvy_create_expense_once', { ...payload, p_request: requestKey });
  if (error) {
    if (error.code === 'P1471') return failure(409, 'Esta tentativa já foi usada com outros dados. Confira a lista de despesas.');
    if (error.code === 'P1472') return failure(410, 'A despesa desta tentativa não está mais disponível. Nenhuma nova despesa foi criada.');
    if (error.code === '42501') return failure(403, 'Operação não permitida.');
    if (error.code === 'P0002') return failure(404, 'Despesa não encontrada.');
    if (error.code === 'P1481') return failure(409, staleMessage);
    if (error.code === '55P03' || error.code === '40P01') return failure(409, 'Alteração concorrente. Confira a versão atual antes de tentar novamente.');
    if (error.code === 'P0001') return failure(409, 'Despesa ou período bloqueado.');
    if (error.code?.startsWith('22')) return failure(400, 'Confira os participantes, a data e os valores.');
    if (id && (error.code === '42883' || error.code === 'PGRST202')) return failure(503,unavailableMessage);
    return failure(500, 'Não foi possível salvar a despesa.');
  }
  // A provider HTTP success is not receipt confirmation. In particular a
  // create retry must preserve its idempotency key when the receipt is unknown.
  const receipt=object(data);
  const validId=typeof receipt?.id==='string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(receipt.id);
  const payer=fields.payer ?? (id ? undefined : user.id);
  if (!validId || !sameId(receipt?.divvyid,group) || hundredths(receipt?.amount)!==cents ||
      (id && !sameId(receipt?.id,id)) || (payer !== undefined && !sameId(receipt?.paidbyuserid,String(payer))) ||
      (fields.date !== undefined && receipt?.date!==fields.date) ||
      (fields.category !== undefined && receipt?.category!==fields.category) ||
      (fields.description !== undefined && receipt?.description!==fields.description)) {
    return failure(503,'Não foi possível confirmar o salvamento. Confira a despesa.');
  }
  const headers: Record<string,string> = {'Cache-Control':'private, no-store'};
  if (id) {
    const etag=expenseRevisionTag(receipt?.revision);
    if (!etag || BigInt(receipt!.revision as string) <= BigInt(revision!)) return failure(503,'Não foi possível confirmar o salvamento. Confira a despesa.');
    headers.ETag=etag;
  }
  return NextResponse.json({ ok: true, expense: data }, { status: id ? 200 : 201, headers });
}
