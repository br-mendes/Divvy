import { NextResponse } from 'next/server';
import { expenseClient } from '@/lib/supabase/server';
import { failure, writeExpense } from '@/app/api/_utils/expenses';
import { hundredths } from '@/lib/splits';

export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ divvyId: string; expenseId: string }> };

export async function GET(_: Request, props: Context) {
  const params = await props.params;

  const {
    divvyId,
    expenseId
  } = params;

  const db = await expenseClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user) return failure(401, 'Entre novamente.');
  const expense = await db.from('expenses').select('id').eq('id', expenseId).eq('divvyid', divvyId).maybeSingle();
  if (expense.error) return failure(500, 'Falha ao consultar a despesa.');
  if (!expense.data) return failure(404, 'Despesa não encontrada.');
  const { data, error } = await db.from('expensesplits').select('participantuserid,amountowed').eq('expenseid', expenseId);
  if (error) return failure(500, 'Falha ao consultar a divisão.');
  const splits = (data ?? []).map(row => ({ userid: row.participantuserid, amount_cents: hundredths(row.amountowed) }));
  if (splits.some(row => row.amount_cents === null)) return failure(409, 'Revise a precisão dos valores antigos.');
  return NextResponse.json({ ok: true, divvyId, expenseId, splits });
}

export async function POST(req: Request, props: Context) {
  const params = await props.params;

  const {
    divvyId,
    expenseId
  } = params;

  return writeExpense(req, divvyId, expenseId, true);
}
