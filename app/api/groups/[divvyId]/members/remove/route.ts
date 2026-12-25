import { NextResponse } from 'next/server';
import { requireUser } from '@/app/api/_utils/supabase';
import { requireMemberOrCreator } from '@/app/api/_utils/divvy';
import { failure as fail } from '@/app/api/_utils/removalDecision';

export const dynamic = 'force-dynamic';
const uuid = (value: unknown): value is string => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);


export async function POST(req: Request, ctx: { params: Promise<{ divvyId: string }> }) {
  const auth = await requireUser();
  if (auth.error) { auth.error.headers.set('Cache-Control', 'private, no-store'); return auth.error; }

  const { supabase, user } = auth;
  const divvyId = (await ctx.params).divvyId;
  const perm = await requireMemberOrCreator(supabase, divvyId, user.id);
  if (!perm.ok) { perm.error.headers.set('Cache-Control', 'private, no-store'); return perm.error; }

  let body: any;
  try { body = await req.json(); } catch { return fail(400, 'Solicitação inválida.'); }
  const target = typeof body?.userIdToRemove === 'string' ? body.userIdToRemove.trim().toLowerCase() : '';
  const reason = typeof body?.reason === 'string' ? body.reason.trim() : '';
  if (!uuid(target)) return fail(400, 'Informe um integrante válido.');
  if (target === user.id.toLowerCase()) return fail(400, 'Use a opção de saída do grupo.');
  if (perm.isAdmin) return fail(501, 'A remoção administrativa de integrantes está temporariamente indisponível.');

  // Canonical table only; the validated marker must come from the DB trigger,
  // not the caller. RETURNING requires the narrow own-receipt SELECT policy.
  const payload = { divvyid: divvyId, type: 'remove_member', status: 'pending',
    requested_by: user.id, target_userid: target, reason: reason || null };
  try {
    const { data, error } = await supabase.from('divvy_requests').insert(payload)
      .select('id,divvyid,type,status,requested_by,target_userid,receipt_verified').single();
    if (error?.code === '22P02') return fail(400, 'Solicitação inválida.');
    if (error?.code === '23505') return fail(409, 'Já existe uma solicitação pendente para este integrante.');
    if (error?.code === '55P03') return fail(409, 'O grupo está sendo alterado. Confira a solicitação antes de tentar novamente.');
    if (error?.code === '42501') return fail(403, 'Não foi possível autorizar esta solicitação.');
    if (error || !uuid(data?.id) || data.receipt_verified !== true
      || data.divvyid !== divvyId.toLowerCase() || data.requested_by !== user.id.toLowerCase()
      || data.target_userid !== target || data.type !== 'remove_member' || data.status !== 'pending') {
      return fail(503, 'Não foi possível confirmar a solicitação. Confira os pedidos antes de tentar novamente.');
    }
    return NextResponse.json({ ok: true, action: 'requested', request: data },
      { headers: { 'Cache-Control': 'private, no-store' } });
  } catch {
    return fail(503, 'Não foi possível confirmar a solicitação. Confira os pedidos antes de tentar novamente.');
  }
}
