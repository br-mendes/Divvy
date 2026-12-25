import { NextResponse } from 'next/server';
import { calendarDate, parseSchedule, todayInBrasilia, uuid } from '@/lib/recurrence';
import { isListedSchedule, type ListedSchedule } from '@/lib/recurringListing';
import { recurringReceipt } from '@/lib/recurringReceipt';
import { hundredths } from '@/lib/splits';
import { expenseClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ divvyId: string }> };
const columns = 'id,group_id,owner_id,description,category,amount_cents,participant_ids,frequency,every,start_on,next_on,active';
const headers = { 'Cache-Control': 'private, no-store' };
const failure = (status: number, message: string) =>
  NextResponse.json({ ok: false, message, error: message }, { status, headers });
const uncertain = () => failure(503, 'Não foi possível confirmar a operação. Confira a lista e as despesas do grupo antes de tentar novamente.');
const unavailable = () => failure(503, 'Não foi possível consultar todas as recorrências. Atualize a lista e tente novamente.');
const record = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);
const sameId = (value: unknown, expected: string) => uuid(value) && value.toLowerCase() === expected;

// The provider must return the actual row we requested. Do not return owner or
// group fields to the UI, but check them before publishing any personal rule.
function listed(scope: {divvyId: string; userId: string}, row: unknown, id?: string): ListedSchedule | null {
  if (!record(row) || !sameId(row.group_id, scope.divvyId) ||
      !sameId(row.owner_id, scope.userId) || !calendarDate(row.start_on)) return null;
  const startOn = row.start_on;
  if (!isListedSchedule(row) || row.id !== row.id.toLowerCase() ||
      (id !== undefined && !sameId(row.id, id)) || startOn > row.next_on ||
      !row.description.trim() || [...row.description.trim()].length > 200 ||
      !row.category.trim() || [...row.category.trim()].length > 100 ||
      row.amount_cents > 999999999999 || row.participant_ids.length > 100 ||
      row.participant_ids.some(participant => participant !== participant.toLowerCase())) return null;
  const { description, category, amount_cents, participant_ids, frequency, every, next_on, active } = row;
  return { id: row.id, description, category, amount_cents, participant_ids, frequency, every, next_on, active };
}

function dbFailure(code?: string) {
  if (code === '42501') return failure(403, 'Operação não permitida para este grupo ou participantes.');
  if (code === '55P03') return failure(409, 'O grupo foi alterado simultaneamente. Atualize a lista e tente novamente.');
  if (code === 'P0002') return failure(404, 'Recorrência não encontrada.');
  if (code === 'P0001') return failure(409, 'Vencimento processado, futuro ou bloqueado. Atualize a lista e confira o período.');
  if (code?.startsWith('22') || code === '23514') return failure(400, 'Confira os dados e se os participantes continuam no grupo.');
  if (code === '42P01' || code === 'PGRST202' || code === 'PGRST205') {
    return failure(503, 'Despesas recorrentes ainda não estão disponíveis.');
  }
  return failure(500, 'Não foi possível concluir a operação de recorrência.');
}
async function context(ctx: Context) {
  if (process.env.DIVVY_RECURRING_ENABLED !== '1') return { response: failure(404, 'Despesas recorrentes não habilitadas.') } as const;
  const { divvyId: requestedGroup } = await ctx.params;
  if (!uuid(requestedGroup)) return { response: failure(400, 'Grupo inválido.') } as const;
  const divvyId = requestedGroup.toLowerCase();
  const db = await expenseClient();
  const { data, error } = await db.auth.getUser();
  if (error && error.status !== 401 && error.name !== 'AuthSessionMissingError') {
    return { response: unavailable() } as const;
  }
  const user = data?.user;
  if (error || !user) return { response: failure(401, 'Entre novamente.') } as const;
  if (!uuid(user.id)) return { response: unavailable() } as const;
  const userId = user.id.toLowerCase();
  const member = await db.from('divvy_members').select('divvy_id,user_id').eq('divvy_id', divvyId).eq('user_id', userId).maybeSingle();
  if (member.error) return { response: dbFailure(member.error.code) } as const;
  if (!member.data) return { response: failure(403, 'Você não pertence a este grupo.') } as const;
  if (!sameId(member.data.divvy_id, divvyId) || !sameId(member.data.user_id, userId)) {
    return { response: unavailable() } as const;
  }
  return { db, divvyId, userId } as const;
}
async function jsonObject(req: Request): Promise<Record<string, unknown> | null> {
  const b = await req.json().catch(() => null);
  return record(b) ? b : null;
}
export async function GET(_: Request, ctx: Context) {
  try {
    const c = await context(ctx);
    if (c.response) return c.response;
    const { data, error, count } = await c.db.from('divvy_expense_schedules').select(columns, { count: 'exact' })
      .eq('group_id', c.divvyId).eq('owner_id', c.userId)
      .order('active', { ascending: false }).order('next_on').order('id').range(0, 100);
    if (error) return dbFailure(error.code);
    if (typeof count !== 'number' || !Number.isSafeInteger(count) || count < 0 ||
        !Array.isArray(data) || data.length !== Math.min(101, count)) return unavailable();
    const schedules: ListedSchedule[] = [];
    const ids = new Set<string>();
    for (const row of data) {
      const schedule = listed(c, row);
      if (!schedule || ids.has(schedule.id.toLowerCase())) return unavailable();
      ids.add(schedule.id.toLowerCase());
      schedules.push(schedule);
    }
    return NextResponse.json({ schedules: schedules.slice(0,100), truncated: count > 100, today: todayInBrasilia() }, { headers });
  } catch {
    return unavailable();
  }
}
export async function POST(req: Request, ctx: Context) {
  try {
    const c = await context(ctx);
    if (c.response) return c.response;
    const b = await jsonObject(req);
    if (!b) return failure(400, 'Dados inválidos.');
    if (b.action === 'generate') {
      if (!uuid(b.id) || !calendarDate(b.due)) return failure(400, 'Selecione um vencimento válido.');
      const id = b.id.toLowerCase();
      // Verify the requested personal rule and its immutable fields; the RPC
      // still rechecks membership, due date and active status under DB locks.
      const current = await c.db.from('divvy_expense_schedules').select(columns)
        .eq('group_id', c.divvyId).eq('owner_id', c.userId).eq('id', id).maybeSingle();
      if (current.error) return dbFailure(current.error.code);
      if (!current.data) return dbFailure('P0002');
      const schedule = listed(c, current.data, id);
      if (!schedule) return unavailable();
      if (!schedule.active || schedule.next_on !== b.due || b.due > todayInBrasilia()) return dbFailure('P0001');
      const { data, error } = await c.db.rpc('divvy_run_expense_schedule', {
        p_group: c.divvyId, p_schedule: id, p_due: b.due,
      });
      if (error) return dbFailure(error.code);
      if (!record(data) || !uuid(data.id) || data.divvyid !== c.divvyId ||
          data.paidbyuserid !== c.userId || data.date !== b.due ||
          hundredths(data.amount) !== schedule.amount_cents || data.category !== schedule.category ||
          data.description !== schedule.description) return uncertain();
      const { id: expenseId, divvyid, paidbyuserid, date, amount, category, description } = data;
      return NextResponse.json({ expense: { id: expenseId, divvyid, paidbyuserid, date, amount, category, description } }, { status: 201, headers });
    }
    if (b.action !== 'create') return failure(400, 'Operação inválida.');
    const schedule = parseSchedule(b);
    if (!schedule) return failure(400, 'Confira valor, categoria, intervalo, participantes e data inicial (hoje ou futura).');
    const { data, error } = await c.db.from('divvy_expense_schedules').insert({
      group_id: c.divvyId, ...schedule,
    }).select(columns).single();
    if (error) return dbFailure(error.code);
    const saved = listed(c, data);
    if (!saved || !record(data) || data.start_on !== schedule.start_on ||
        recurringReceipt(201, { schedule: saved }, {
          type:'create', description:schedule.description, amountCents:schedule.amount_cents,
          category:schedule.category, frequency:schedule.frequency, every:schedule.every,
          startOn:schedule.start_on, participants:schedule.participant_ids,
        }).kind !== 'confirmed') return uncertain();
    return NextResponse.json({ schedule: saved }, { status: 201, headers });
  } catch {
    return uncertain();
  }
}
export async function PATCH(req: Request, ctx: Context) {
  try {
    const c = await context(ctx);
    if (c.response) return c.response;
    const b = await jsonObject(req);
    if (!b || !uuid(b.id) || typeof b.active !== 'boolean') return failure(400, 'Recorrência inválida.');
    const id = b.id.toLowerCase();
    const { data, error } = await c.db.from('divvy_expense_schedules').update({ active: b.active })
      .eq('id', id).eq('group_id', c.divvyId).eq('owner_id', c.userId).select(columns).maybeSingle();
    if (error) return dbFailure(error.code);
    if (!data) return dbFailure('P0002');
    const schedule = listed(c, data, id);
    if (!schedule || schedule.active !== b.active) return uncertain();
    return NextResponse.json({ schedule }, { headers });
  } catch {
    return uncertain();
  }
}
