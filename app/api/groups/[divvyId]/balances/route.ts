import { NextResponse } from 'next/server';
import { expenseClient } from '@/lib/supabase/server';
import { expenseBalancesCents } from '@/lib/splits';
import { applyConfirmedPayments } from '@/lib/confirmedPayments';
import { suggestSettlement } from '@/lib/settlement';
import { failure } from '@/app/api/_utils/expenses';

export const dynamic = 'force-dynamic';

function validDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(value + 'T00:00:00Z');
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0,10) === value;
}

export async function GET(req: Request, props: { params: Promise<{ divvyId: string }> }) {
  const params = await props.params;

  const {
    divvyId
  } = params;

  const db = await expenseClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user) return failure(401, 'Entre novamente.');
  const members = await db.from('divvy_members').select('user_id,role', { count: 'exact' })
    .eq('divvy_id', divvyId);
  if (members.error || members.data.length !== members.count) return failure(503, 'Lista de membros indisponível.');
  const ids = members.data.map(row => row.user_id);
  if (!ids.includes(user.id)) return failure(403, 'Acesso restrito aos membros do grupo.');
  const filter = new URL(req.url).searchParams;
  const from = filter.get('from');
  const to = filter.get('to');
  if ([from, to].some(d => d && !validDate(d)) ||
      (from && to && from > to)) return failure(400, 'Período inválido.');

  let query = db.from('expenses').select('id,amount,paidbyuserid,currency', { count: 'exact' })
    .eq('divvyid', divvyId);
  if (from) query = query.gte('date', from);
  if (to) query = query.lte('date', to);
  const expenses = await query;
  if (expenses.error || expenses.data.length !== expenses.count) {
    return failure(503, 'Consulta incompleta. Escolha um período menor e tente novamente.');
  }
  const splits = [];
  for (let offset = 0; offset < expenses.data.length; offset += 50) {
    const batch = expenses.data.slice(offset, offset + 50).map(row => row.id);
    const result = await db.from('expensesplits')
      .select('expenseid,participantuserid,amountowed', { count: 'exact' }).in('expenseid', batch);
    if (result.error || result.data.length !== result.count) return failure(503, 'Não foi possível ler todos os rateios.');
    splits.push(...result.data);
  }
  const amounts = expenseBalancesCents(ids, expenses.data, splits);
  if (!amounts) return failure(409, 'Saldo indisponível. Confira a moeda, os membros e a soma de cada rateio.');
  const includesPayments = process.env.DIVVY_SETTLEMENT_LEDGER_ENABLED === '1' && !from && !to;
  let summary: {userId:string;balanceCents:number;adjustmentCents:number}[] = amounts.map(row=>({
    userId:row.userId,balanceCents:row.balanceCents,adjustmentCents:0,
  }));
  let pendingCount=0;
  if (includesPayments) {
    const [confirmed,pending]=await Promise.all([
      db.from('divvy_settlement_payments').select('from_user_id,to_user_id,amount_cents',{count:'exact'})
        .eq('group_id',divvyId).eq('status','confirmed'),
      db.from('divvy_settlement_payments').select('id',{count:'exact',head:true})
        .eq('group_id',divvyId).eq('status','pending'),
    ]);
    if (confirmed.error||confirmed.data.length!==confirmed.count||pending.error||pending.count===null) {
      return failure(503,'Não foi possível considerar todos os acertos. Tente novamente.');
    }
    const adjusted=applyConfirmedPayments(amounts,confirmed.data);
    if (!adjusted) return failure(409,'Não foi possível conciliar os acertos com os integrantes atuais do grupo.');
    summary=adjusted;
    pendingCount=pending.count;
  }
  const settlement=suggestSettlement(summary);
  if (!settlement) return failure(409,'Os créditos e débitos não fecham.');
  const balances=amounts.map((row,i)=>({
    userId:row.userId,paid:row.paidCents/100,owed:row.owedCents/100,
    balance:summary[i].balanceCents/100,confirmed_adjustment:summary[i].adjustmentCents/100,
  }));
  const names = new Map<string, string>();
  for (let offset = 0; offset < ids.length; offset += 50) {
    const profiles = await db.from('userprofiles').select('id,fullname,displayname').in('id', ids.slice(offset, offset + 50));
    for (const p of profiles.data ?? []) {
      const name = p.displayname || p.fullname;
      if (name) names.set(p.id, name);
    }
  }
  const roles = new Map(members.data.map(row => [row.user_id, row.role]));
  const member_balances = balances.map(row => ({
    user_id: row.userId, full_name: names.get(row.userId) || row.userId.slice(0, 8),
    email: '', role: roles.get(row.userId), total_paid: row.paid, total_owes: row.owed,
    net_balance: row.balance, balance_amount: row.balance, confirmed_adjustment: row.confirmed_adjustment,
    color: row.balance > 0 ? 'green' : row.balance < 0 ? 'red' : 'gray',
  }));
  return NextResponse.json({
    ok: true, divvyId, balances, member_balances,
    total_expenses: expenses.data.length, calculation_date: new Date().toISOString(),
    settlement: { basis: includesPayments ? 'confirmed_payments' : 'expenses_only', currency: 'BRL', transfers: settlement, pendingCount },
  }, { headers: { 'Cache-Control': 'private, no-store' } });
}
