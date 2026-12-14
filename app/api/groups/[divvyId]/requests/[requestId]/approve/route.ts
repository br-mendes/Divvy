import { NextResponse } from 'next/server';

import { requireUser } from '@/app/api/_utils/supabase';
import { MEMBERSHIP_SHAPES, requireMemberOrCreator, tryQuery } from '@/app/api/_utils/divvy';

export const dynamic = 'force-dynamic';

const CANDIDATES = [
  { table: 'divvy_requests', divvyCol: 'divvyid', idCol: 'id' },
  { table: 'divvy_requests', divvyCol: 'divvy_id', idCol: 'id' },
  { table: 'requests', divvyCol: 'divvyid', idCol: 'id' },
  { table: 'requests', divvyCol: 'divvy_id', idCol: 'id' },
] as const;

async function pick(supabase: any) {
  for (const c of CANDIDATES) {
    const r = await tryQuery(() => {
      const query = supabase.from(c.table).select('id').limit(1);
      return query.then(({ data, error }: any) => ({ data, error }));
    });
    if (r.ok) return c;
  }
  return null;
}

async function removeMember(supabase: any, divvyId: string, userIdToRemove: string) {
  for (const s of MEMBERSHIP_SHAPES) {
    const exists = await tryQuery(() => {
      const query = supabase.from(s.table).select('id').limit(1);
      return query.then(({ data, error }: any) => ({ data, error }));
    });
    if (!exists.ok) continue;

    const del = await supabase
      .from(s.table)
      .delete()
      .eq(s.groupIdCol, divvyId)
      .eq(s.userIdCol, userIdToRemove);

    if (!del.error) return { ok: true as const, via: s.table };
  }

  return { ok: false as const, via: 'none' };
}

export async function POST(_req: Request, ctx: { params: Promise<{ divvyId: string; requestId: string }> }) {
  const auth = await requireUser();
  if (auth.error) return auth.error;

  const { supabase, user } = auth;
  const { divvyId, requestId } = (await ctx.params);

  const perm = await requireMemberOrCreator(supabase, divvyId, user.id);
  if (!perm.ok) return perm.error;
  if (!perm.isAdmin) return NextResponse.json({ ok: false, error: 'Forbidden' }, { status: 403 });

  const picked = await pick(supabase);
  if (!picked) return NextResponse.json({ ok: false, error: 'No requests table found.' }, { status: 500 });

  const { data: reqRow, error: loadErr } = await supabase
    .from(picked.table)
    .select('*')
    .eq(picked.divvyCol, divvyId)
    .eq(picked.idCol, requestId)
    .maybeSingle();

  if (loadErr) return NextResponse.json({ ok: false, error: loadErr.message }, { status: 500 });
  if (!reqRow) return NextResponse.json({ ok: false, error: 'Not found' }, { status: 404 });

  const type = String((reqRow as any).type ?? '');
  const status = String((reqRow as any).status ?? '');
  if (status !== 'pending') {
    return NextResponse.json({ ok: false, error: 'Request is not pending' }, { status: 400 });
  }

  if (type === 'remove_member') {
    const target = String((reqRow as any).target_userid ?? (reqRow as any).targetuserid ?? '');
    if (!target) return NextResponse.json({ ok: false, error: 'Missing target' }, { status: 400 });

    const removed = await removeMember(supabase, divvyId, target);
    if (!removed.ok) {
      return NextResponse.json({ ok: false, error: 'Failed to remove member.' }, { status: 500 });
    }
  }

  const patch: any = { status: 'approved', decided_by: user.id, decidedat: new Date().toISOString(), updatedat: new Date().toISOString() };
  const { error: updErr } = await supabase
    .from(picked.table)
    .update(patch)
    .eq(picked.divvyCol, divvyId)
    .eq(picked.idCol, requestId);

  if (updErr) return NextResponse.json({ ok: false, error: updErr.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
