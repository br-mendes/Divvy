import { NextResponse } from 'next/server';
import { requireUser } from '@/app/api/_utils/supabase';
import { requireMemberOrCreator } from '@/app/api/_utils/divvy';

export const dynamic = 'force-dynamic';

export async function POST(_req: Request, ctx: { params: Promise<{ divvyId: string; requestId: string }> }) {
  const auth = await requireUser();
  if (auth.error) { auth.error.headers.set('Cache-Control','private, no-store'); return auth.error; }

  const { supabase, user } = auth;
  const { divvyId } = await ctx.params;
  const perm = await requireMemberOrCreator(supabase, divvyId, user.id);
  if (!perm.ok) { perm.error.headers.set('Cache-Control','private, no-store'); return perm.error; }
  if (!perm.isAdmin) return NextResponse.json({ ok: false, error: 'Acesso negado.' },
    { status: 403, headers: { 'Cache-Control': 'private, no-store' } });

  return NextResponse.json({ ok: false, error: 'A aprovação administrativa está temporariamente indisponível.' },
    { status: 501, headers: { 'Cache-Control': 'private, no-store' } });
}
