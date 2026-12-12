import { NextResponse } from 'next/server';

import { requireUser } from '@/app/api/_utils/supabase';
import { getGroupRow } from '@/app/api/_utils/divvy';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const auth = await requireUser();
  if (auth.error) return auth.error;

  const { supabase, user } = auth;

  let body: any = {};
  try {
    body = await req.json();
  } catch {
    body = {};
  }

  const divvyId = String(body?.divvyId ?? body?.id ?? '').trim();
  if (!divvyId) return NextResponse.json({ ok: false, error: 'Missing divvyId' }, { status: 400 });

  // Prevent creator from leaving without transferring ownership.
  const g = await getGroupRow(supabase, divvyId);
  if (g.ok) {
    const ownerId = String(g.group?.[g.shape.ownerCol] ?? '');
    if (ownerId && ownerId === user.id) {
      return NextResponse.json({ ok: false, error: 'Creator cannot leave the group.' }, { status: 400 });
    }
  }

  const { data, error } = await supabase.from('divvy_members').delete()
    .eq('divvy_id', divvyId).eq('user_id', user.id).select('user_id').maybeSingle();
  if (error || !data) return NextResponse.json({ ok: false, error: 'Não foi possível sair do grupo.' }, { status: 409 });
  return NextResponse.json({ ok: true, action: 'left' });
}
