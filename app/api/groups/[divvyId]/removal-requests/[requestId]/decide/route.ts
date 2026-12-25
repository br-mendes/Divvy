import { requireUser } from '@/app/api/_utils/supabase';
import { requireMemberOrCreator } from '@/app/api/_utils/divvy';
import { failure, rejectRemoval } from '@/app/api/_utils/removalDecision';

export const dynamic = 'force-dynamic';

export async function POST(req: Request, ctx: { params: Promise<{ divvyId: string; requestId: string }> }) {
  const auth = await requireUser();
  if (auth.error) { auth.error.headers.set('Cache-Control', 'private, no-store'); return auth.error; }
  const { supabase, user } = auth;
  const { divvyId, requestId } = await ctx.params;

  const perm = await requireMemberOrCreator(supabase, divvyId, user.id);
  if (!perm.ok) { perm.error.headers.set('Cache-Control', 'private, no-store'); return perm.error; }
  if (!perm.isAdmin) return failure(403, 'Acesso negado.');

  let body: any;
  try { body = await req.json(); } catch { return failure(400, 'Decisão inválida.'); }
  const decision = typeof body?.decision === 'string' ? body.decision.toLowerCase() : '';
  if (decision !== 'approved' && decision !== 'rejected') return failure(400, 'Decisão inválida.');
  if (decision === 'approved') return failure(501, 'A aprovação administrativa de remoção está temporariamente indisponível.');
  const note = typeof body?.note === 'string' ? body.note.trim() || null : null;
  return rejectRemoval(supabase, divvyId, requestId, user.id, note);
}
