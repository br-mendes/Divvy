import { NextResponse } from 'next/server';
import { failure } from '@/app/api/_utils/expenses';
import { calendarDate, parseSchedule, todayInBrasilia, uuid } from '@/lib/recurrence';
import { expenseClient } from '@/lib/supabase/server';

type Context = { params: Promise<{ divvyId: string }> };
const columns = 'id,description,category,amount_cents,participant_ids,frequency,every,next_on,active';

function dbFailure(code?: string) {
  if (code === '42501') return failure(403, 'Operação não permitida para este grupo ou participantes.');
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
  const { divvyId } = await ctx.params;
  if (!uuid(divvyId)) return { response: failure(400, 'Grupo inválido.') } as const;
  const db = await expenseClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user) return { response: failure(401, 'Entre novamente.') } as const;
  const member = await db.from('divvy_members').select('user_id').eq('divvy_id', divvyId).eq('user_id', user.id).maybeSingle();
  if (member.error) return { response: dbFailure(member.error.code) } as const;
  if (!member.data) return { response: failure(403, 'Você não pertence a este grupo.') } as const;
  return { db, divvyId } as const;
}
async function jsonObject(req: Request): Promise<Record<string, unknown> | null> {
  const b = await req.json().catch(() => null);
  return b && typeof b === 'object' && !Array.isArray(b) ? b : null;
}
export async function GET(_: Request, ctx: Context) {
  const c = await context(ctx);
  if (c.response) return c.response;
  const { data, error } = await c.db.from('divvy_expense_schedules').select(columns)
    .eq('group_id', c.divvyId).order('active', { ascending: false }).order('next_on').order('id').range(0, 100);
  if (error) return dbFailure(error.code);
  return NextResponse.json({ schedules: data.slice(0,100), truncated: data.length > 100, today: todayInBrasilia() });
}
export async function POST(req: Request, ctx: Context) {
  const c = await context(ctx);
  if (c.response) return c.response;
  const b = await jsonObject(req);
  if (!b) return failure(400, 'Dados inválidos.');
  if (b.action === 'generate') {
    if (!uuid(b.id) || !calendarDate(b.due)) return failure(400, 'Selecione um vencimento válido.');
    const { data, error } = await c.db.rpc('divvy_run_expense_schedule', {
      p_group: c.divvyId, p_schedule: b.id, p_due: b.due,
    });
    return error ? dbFailure(error.code) : NextResponse.json({ expense: data }, { status: 201 });
  }
  if (b.action !== 'create') return failure(400, 'Operação inválida.');
  const schedule = parseSchedule(b);
  if (!schedule) return failure(400, 'Confira valor, categoria, intervalo, participantes e data inicial (hoje ou futura).');
  const { data, error } = await c.db.from('divvy_expense_schedules').insert({
    group_id: c.divvyId, ...schedule,
  }).select(columns).single();
  return error ? dbFailure(error.code) : NextResponse.json({ schedule: data }, { status: 201 });
}
export async function PATCH(req: Request, ctx: Context) {
  const c = await context(ctx);
  if (c.response) return c.response;
  const b = await jsonObject(req);
  if (!b || !uuid(b.id) || typeof b.active !== 'boolean') return failure(400, 'Recorrência inválida.');
  const { data, error } = await c.db.from('divvy_expense_schedules').update({ active: b.active })
    .eq('id', b.id).eq('group_id', c.divvyId).select(columns).maybeSingle();
  return error ? dbFailure(error.code) : data ? NextResponse.json({ schedule: data }) : dbFailure('P0002');
}
