import { NextResponse } from 'next/server';
import { expenseClient } from '@/lib/supabase/server';
import { failure } from './expenses';

export const uuid = (value: unknown): value is string =>
  typeof value === 'string' && /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(value);

export async function invitation(token: unknown, accept: boolean) {
  if (!uuid(token)) return failure(400, 'Link de convite inválido.');
  const db = await expenseClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user) return failure(401, 'Entre com o e-mail convidado.');
  const { data, error } = await db.rpc(accept ? 'divvy_redeem' : 'divvy_invite_name', { p_token: token });
  if (error && error.code !== '42501') return failure(503, 'Não foi possível processar o convite. Tente novamente.');
  if (!data || error) return failure(403, 'Convite indisponível. Confira a validade e a conta conectada.');
  return NextResponse.json(accept ? { ok: true, divvyId: data } :
    { ok: true, invite: { valid: true, divvy: { name: data } } }, { headers: { 'Cache-Control': 'no-store' } });
}
