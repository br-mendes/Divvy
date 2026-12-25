import { NextResponse } from 'next/server';
import { expenseClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

const headers = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' };
const uuid = (value: unknown): value is string =>
  typeof value === 'string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(value);

function failure(status: number, error: string) {
  return NextResponse.json({ ok: false, error }, { status, headers });
}

const unavailable = () => failure(503, 'Não foi possível confirmar a situação da saída. Consulte novamente antes de tomar outra ação.');
const unauthorized = () => failure(401, 'Entre na sua conta para continuar.');

async function actor() {
  try {
    const supabase = await expenseClient();
    const { data, error } = await supabase.auth.getUser();
    if (error) {
      const code = error.code;
      const expired = error.status === 401 || error.name === 'AuthSessionMissingError' ||
        code === 'session_not_found' || code === 'session_expired' ||
        code === 'refresh_token_not_found' || code === 'invalid_jwt';
      return { response: expired ? unauthorized() : unavailable() };
    }
    if (!data?.user) return { response: unauthorized() };
    if (!uuid(data.user.id)) return { response: unavailable() };
    return { supabase, userId: data.user.id.toLowerCase() };
  } catch {
    return { response: unavailable() };
  }
}

function rpcFailure(code: unknown) {
  switch (code) {
    case '42501': return failure(403, 'O acesso ou o vínculo com o grupo não foi confirmado.');
    case 'P1510': return failure(400, 'O criador do grupo não pode sair.');
    case 'P1511': return failure(409, 'Não é possível sair enquanto houver saldo, pendências ou dados financeiros não confirmados.');
    case '55P03': return failure(409, 'O grupo está sendo atualizado. Consulte novamente antes de sair.');
    default: return unavailable();
  }
}

function scopedReceipt(data: unknown, divvyId: string, userId: string): data is Record<string, unknown> {
  return Boolean(data && typeof data === 'object' && !Array.isArray(data) &&
    'divvyId' in data && data.divvyId === divvyId && 'userId' in data && data.userId === userId);
}

export async function GET(req: Request) {
  const auth = await actor();
  if (auth.response) return auth.response;
  const values = new URL(req.url).searchParams.getAll('divvyId');
  if (values.length !== 1 || !uuid(values[0])) return failure(400, 'Grupo inválido.');
  const divvyId = values[0].toLowerCase();
  const { supabase, userId } = auth;
  try {
    const { data, error } = await supabase.rpc('divvy_leave_group_status', { p_divvy_id: divvyId });
    if (error) return rpcFailure(error.code);
    if (!scopedReceipt(data, divvyId, userId)) return unavailable();
    const { state, reason } = data;
    if (state === 'blocked' && (reason === 'owner' || reason === 'financial')) {
      return NextResponse.json({ ok: true, divvyId, userId, state, reason }, { headers });
    }
    if ((state === 'eligible' || state === 'left') && reason === undefined) {
      return NextResponse.json({ ok: true, divvyId, userId, state }, { headers });
    }
    return unavailable();
  } catch {
    return unavailable();
  }
}

export async function POST(req: Request) {
  const auth = await actor();
  if (auth.response) return auth.response;
  const origin = req.headers.get('origin');
  if ((origin !== null && origin !== new URL(req.url).origin) || req.headers.get('sec-fetch-site') === 'cross-site') {
    return failure(403, 'Origem da solicitação não permitida.');
  }
  const body = await req.json().catch(() => null);
  const raw = body?.divvyId ?? body?.id;
  if (!uuid(raw) || (body?.divvyId !== undefined && body?.id !== undefined &&
      (!uuid(body.divvyId) || !uuid(body.id) || body.divvyId.toLowerCase() !== body.id.toLowerCase()))) {
    return failure(400, 'Grupo inválido.');
  }
  const divvyId = raw.toLowerCase();
  const { supabase, userId } = auth;
  try {
    const { data, error } = await supabase.rpc('divvy_leave_group', { p_divvy_id: divvyId });
    if (error) return rpcFailure(error.code);
    if (!scopedReceipt(data, divvyId, userId) || data.departed !== true) return unavailable();
    return NextResponse.json({ ok: true, divvyId, userId, action: 'left' }, { headers });
  } catch {
    return unavailable();
  }
}
