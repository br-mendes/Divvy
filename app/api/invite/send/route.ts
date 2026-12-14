import { NextResponse } from 'next/server';
import { expenseClient } from '@/lib/supabase/server';
import { uuid } from '@/app/api/_utils/invitations';
import { failure } from '@/app/api/_utils/expenses';

export async function POST(req: Request) {
  const db = await expenseClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user) return failure(401, 'Entre novamente.');
  const body = await req.json().catch(() => null);
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (!uuid(body?.divvyId) || !email || email.length > 254) return failure(400, 'Confira o grupo e o e-mail.');
  const { data, error } = await db.rpc('divvy_invite', { p_group: body.divvyId, p_email: email });
  if (error?.code === '42501') return failure(403, 'Somente administradores podem gerar convites.');
  if (error?.code === '22023') return failure(400, 'Confira o e-mail.');
  if (error || !uuid(data)) return failure(503, 'Não foi possível gerar o convite.');
  return NextResponse.json({ ok: true, inviteLink: '/invite/' + data }, { headers: { 'Cache-Control': 'no-store' } });
}
