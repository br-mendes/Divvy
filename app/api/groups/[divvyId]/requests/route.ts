import { NextResponse } from 'next/server';

import { requireUser } from '@/app/api/_utils/supabase';
import { requireMemberOrCreator, tryQuery } from '@/app/api/_utils/divvy';

export const dynamic = 'force-dynamic';

const CANDIDATES = [
  { table: 'divvy_requests', divvyCol: 'divvyid' },
  { table: 'divvy_requests', divvyCol: 'divvy_id' },
  { table: 'requests', divvyCol: 'divvyid' },
  { table: 'requests', divvyCol: 'divvy_id' },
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

export async function GET(_req: Request, ctx: { params: Promise<{ divvyId: string }> }) {
  const auth = await requireUser();
  if (auth.error) return auth.error;

  const { supabase, user } = auth;
  const divvyId = (await ctx.params).divvyId;

  const perm = await requireMemberOrCreator(supabase, divvyId, user.id);
  if (!perm.ok) return perm.error;

  if (!perm.isAdmin) {
    // normal members don't need this tab
    return NextResponse.json({ ok: false, error: 'Forbidden' }, { status: 403 });
  }

  const picked = await pick(supabase);
  if (!picked) return NextResponse.json({ ok: true, divvyId, requests: [], note: 'No requests table found.' });

  const listBy = (created: 'createdat' | 'created_at') => supabase
    .from(picked.table)
    .select('*')
    .eq(picked.divvyCol, divvyId)
    .order(created, { ascending: false })
    .order('id', { ascending: false });

  let { data, error } = await listBy('createdat');
  // The current schema has createdat; some legacy installations use created_at.
  // Ordering by both at once fails if either column is absent.
  if (error?.code === '42703') ({ data, error } = await listBy('created_at'));

  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, divvyId, requests: data ?? [], source: picked });
}
