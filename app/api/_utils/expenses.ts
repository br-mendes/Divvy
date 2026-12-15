import { NextResponse } from 'next/server';
import { hundredths, prepareSplits } from '@/lib/splits';
import { expenseClient } from '@/lib/supabase/server';
import { isExpenseRequestKey } from '@/lib/expenseCreateAttempt';

export const failure = (status: number, message: string) =>
  NextResponse.json({ ok: false, message, error: message }, { status });

export async function writeExpense(req: Request, group: string, id: string | null, splitsOnly = false) {
  const db = await expenseClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user) return failure(401, 'Entre novamente.');
  const requestKey = id === null ? req.headers.get('Idempotency-Key') : null;
  if (requestKey !== null && !isExpenseRequestKey(requestKey)) {
    return failure(400, 'Identificador da tentativa inválido.');
  }
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) return failure(400, 'Dados inválidos.');
  let cents = hundredths(body.amount);
  if (id && (splitsOnly || body.amount === undefined)) {
    const { data, error } = await db.from('expenses').select('amount').eq('divvyid', group).eq('id', id).maybeSingle();
    if (error) return failure(500, 'Falha ao consultar a despesa.');
    if (!data) return failure(404, 'Despesa não encontrada.');
    cents = hundredths(data.amount);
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
  const { data, error } = requestKey === null
    ? await db.rpc('divvy_save_expense', { ...payload, p_expense: id })
    : await db.rpc('divvy_create_expense_once', { ...payload, p_request: requestKey });
  if (error) {
    if (error.code === 'P1471') return failure(409, 'Esta tentativa já foi usada com outros dados. Confira a lista de despesas.');
    if (error.code === 'P1472') return failure(410, 'A despesa desta tentativa não está mais disponível. Nenhuma nova despesa foi criada.');
    if (error.code === '42501') return failure(403, 'Operação não permitida.');
    if (error.code === 'P0002') return failure(404, 'Despesa não encontrada.');
    if (error.code === 'P0001') return failure(409, 'Despesa ou período bloqueado.');
    if (error.code?.startsWith('22')) return failure(400, 'Confira os participantes, a data e os valores.');
    return failure(500, 'Não foi possível salvar a despesa.');
  }
  return NextResponse.json({ ok: true, expense: data }, { status: id ? 200 : 201 });
}
