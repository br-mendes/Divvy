import { NextResponse } from 'next/server';
import { expenseClient } from '@/lib/supabase/server';
import { expenseBalancesCents, hundredths } from '@/lib/splits';
import { applyConfirmedPayments } from '@/lib/confirmedPayments';
import { suggestSettlement } from '@/lib/settlement';
import { financialMemberIds, isHistoricalSettlement } from '@/lib/financialMemberHistory';

export const dynamic = 'force-dynamic';

const headers = { 'Cache-Control': 'private, no-store' };
const failure = (status: number, message: string) =>
  NextResponse.json({ ok: false, message, error: message }, { status, headers });
const unavailable = () => failure(503, 'Não foi possível consultar todos os saldos. Tente novamente.');
const denied = () => failure(403, 'Acesso restrito aos membros do grupo.');
const uuid = (value: unknown): value is string =>
  typeof value === 'string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(value);
const canonicalUuid = (value: unknown): value is string => uuid(value) && value === value.toLowerCase();
const object = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);
const count = (value: unknown, max: number): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= max;
const rows = <T>(value: unknown, total: unknown, max: number, valid: (row: unknown) => row is T): T[] | null =>
  count(total, max) && Array.isArray(value) && value.length === total && value.every(valid) ? value : null;

function validDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000-')) return false;
  const d = new Date(value + 'T00:00:00Z');
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0,10) === value;
}

type Member = {user_id:string;role:string|null;former:boolean};
type Expense = {id:string;paidbyuserid:string;amount:string;currency:string|null};
type Split = {expenseid:string;participantuserid:string;amountowed:string};
type Confirmed = {id:string;from_user_id:string;to_user_id:string;amount_cents:number};
type Profile = {id:string;name:string|null};

const member = (row: unknown): row is Member =>
  object(row) && canonicalUuid(row.user_id) && (row.former === true
    ? row.role === null : row.former === false && typeof row.role === 'string' && ['owner','admin','member'].includes(row.role));
const expense = (row: unknown): row is Expense =>
  object(row) && canonicalUuid(row.id) && canonicalUuid(row.paidbyuserid) && typeof row.amount === 'string' &&
  (row.currency === null || typeof row.currency === 'string');
const split = (row: unknown): row is Split =>
  object(row) && canonicalUuid(row.expenseid) && canonicalUuid(row.participantuserid) && typeof row.amountowed === 'string';
const payment = (row: unknown): row is Confirmed =>
  object(row) && canonicalUuid(row.id) && canonicalUuid(row.from_user_id) && canonicalUuid(row.to_user_id) && typeof row.amount_cents === 'number';
const profile = (row: unknown): row is Profile =>
  object(row) && canonicalUuid(row.id) && (row.name === null || typeof row.name === 'string');

export async function GET(req: Request, props: { params: Promise<{ divvyId: string }> }) {
  try {
    const db = await expenseClient();
    const { data, error: authError } = await db.auth.getUser();
    const user = data?.user;
    if (authError) {
      if (authError.status !== 401 && authError.name !== 'AuthSessionMissingError') return unavailable();
      return failure(401, 'Entre novamente.');
    }
    if (!user) return failure(401, 'Entre novamente.');
    if (!uuid(user.id)) return unavailable();
    const params = await props.params;
    if (!uuid(params.divvyId)) return failure(400, 'Grupo inválido.');
    const divvyId = params.divvyId.toLowerCase(), userId = user.id.toLowerCase();
    const filter = new URL(req.url).searchParams;
    const from = filter.get('from') || null;
    const to = filter.get('to') || null;
    if (filter.getAll('from').length > 1 || filter.getAll('to').length > 1 ||
        [from, to].some(d => d !== null && !validDate(d)) || (from && to && from > to)) {
      return failure(400, 'Período inválido.');
    }
    const includesPayments = process.env.DIVVY_SETTLEMENT_LEDGER_ENABLED === '1' && !from && !to;
    const { data: snapshot, error } = await db.rpc('divvy_balance_snapshot', {
      p_group: divvyId, p_from: from, p_to: to, p_include_payments: includesPayments,
    });
    if (error?.code === '42501') return denied();
    if (error?.code === 'P1541') return failure(503, 'Consulta muito extensa. Escolha um período menor e tente novamente.');
    if (error || !object(snapshot) || snapshot.divvyId !== divvyId || snapshot.userId !== userId ||
        snapshot.from !== from || snapshot.to !== to || snapshot.includesPayments !== includesPayments) return unavailable();

    const members = rows(snapshot.members, snapshot.memberCount, 1000, member);
    const expenses = rows(snapshot.expenses, snapshot.expenseCount, 1000, expense);
    const splits = rows(snapshot.splits, snapshot.splitCount, 20000, split);
    const confirmed = rows(snapshot.confirmed, snapshot.confirmedCount, 1000, payment);
    const profiles = Array.isArray(snapshot.profiles) && snapshot.profiles.length <= 1000 &&
      snapshot.profiles.every(profile) ? snapshot.profiles : null;
    if (!members || !expenses || !splits || !confirmed || !profiles ||
        !count(snapshot.pendingCount, 1000) || (!includesPayments && (confirmed.length || snapshot.pendingCount)) ||
        new Set(members.map(m=>m.user_id)).size !== members.length ||
        new Set(confirmed.map(p=>p.id)).size !== confirmed.length ||
        new Set(profiles.map(p=>p.id)).size !== profiles.length) return unavailable();

    const active = members.filter(m => !m.former).map(m => m.user_id);
    const activeIds = new Set(active);
    if (!activeIds.has(userId)) return denied();
    const ids = financialMemberIds(active, members.filter(m => m.former).map(m => m.user_id));
    if (!ids) return unavailable();
    const amounts = expenseBalancesCents(ids, expenses, splits);
    if (!amounts) return failure(409, 'Saldo indisponível. Confira a moeda, os membros e a soma de cada rateio.');
    const summary = applyConfirmedPayments(amounts, confirmed);
    if (!summary) return failure(409, 'Não foi possível conciliar os acertos com os integrantes do grupo.');
    const settlement = suggestSettlement(summary);
    if (!settlement) return failure(409, 'Os créditos e débitos não fecham.');
    // Legacy response fields are numbers in reais. Reject totals whose cents
    // would change on that conversion rather than silently round a large total.
    const exactReais = (cents: number) => hundredths(Math.abs(cents/100)) === Math.abs(cents);
    if (amounts.some((r,i) => ![r.paidCents,r.owedCents,summary[i].balanceCents,summary[i].adjustmentCents].every(exactReais))) {
      return failure(409, 'Saldo fora do limite seguro de precisão.');
    }
    const balances = amounts.map((row,i) => ({
      userId: row.userId, paid: row.paidCents/100, owed: row.owedCents/100,
      balance: summary[i].balanceCents/100, confirmed_adjustment: summary[i].adjustmentCents/100,
    }));

    const names = new Map<string, string>();
    for (const p of profiles) {
      if (!activeIds.has(p.id)) return unavailable();
      if (p.name) names.set(p.id, p.name);
    }
    const roles = new Map(members.filter(m => !m.former).map(m => [m.user_id, m.role]));
    const member_balances = balances.map(row => ({
      user_id: row.userId, full_name: activeIds.has(row.userId)
        ? names.get(row.userId) || row.userId.slice(0, 8)
        : 'Ex-integrante (' + row.userId.slice(0, 8) + ')',
      ...(!activeIds.has(row.userId) ? { former: true } : {}),
      email: '', role: roles.get(row.userId), total_paid: row.paid, total_owes: row.owed,
      net_balance: row.balance, balance_amount: row.balance, confirmed_adjustment: row.confirmed_adjustment,
      color: row.balance > 0 ? 'green' : row.balance < 0 ? 'red' : 'gray',
    }));
    return NextResponse.json({
      ok: true, divvyId, balances, member_balances,
      total_expenses: expenses.length, calculation_date: new Date().toISOString(),
      settlement: {
        basis: includesPayments ? 'confirmed_payments' : 'expenses_only', currency: 'BRL',
        transfers: settlement, pendingCount: snapshot.pendingCount,
        ...(isHistoricalSettlement(settlement, activeIds) ? { historicalOnly: true } : {}),
      },
    }, { headers });
  } catch {
    return unavailable();
  }
}
