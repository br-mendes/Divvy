import { NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export async function GET() {
  const supabase = await createSupabaseServerClient();

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return NextResponse.json({ ok: false, code: 'UNAUTHENTICATED', message: 'You must be logged in' }, { status: 401 });
  }

  const { data: memberships, error: memError } = await supabase
    .from('divvy_members')
    .select('divvy_id')
    .eq('user_id', user.id);

  if (memError) {
    return NextResponse.json({ ok: false, code: 'DB_ERROR', message: 'Não foi possível consultar os vínculos.' }, { status: 500 });
  }

  const ids = (memberships ?? []).map((m: any) => m.divvy_id).filter(Boolean);
  if (ids.length === 0) {
    return NextResponse.json({ ok: true, groups: [] });
  }

  const { data: groups, error: groupsError } = await supabase
    .from('divvies')
    .select('id,name,type,creatorid,createdat,isarchived,endedat,description')
    .in('id', ids)
    .order('createdat', { ascending: false });

  if (groupsError) {
    return NextResponse.json({ ok: false, code: 'DB_ERROR', message: 'Não foi possível consultar os grupos.' }, { status: 500 });
  }

  return NextResponse.json({ ok: true, groups: groups ?? [] });
}

export async function POST(req: Request) {
  const supabase = await createSupabaseServerClient();

  const sb = supabase as any;

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return NextResponse.json({ ok: false, code: 'UNAUTHENTICATED', message: 'You must be logged in' }, { status: 401 });
  }

  const body = await req.json().catch(() => ({} as any));
  const recurringRules = process.env.DIVVY_RECURRING_RULES_ENABLED === '1';
  if (recurringRules && body?.is_fixed !== undefined && typeof body.is_fixed !== 'boolean') {
    return NextResponse.json({ ok: false, code: 'VALIDATION', message: 'Informe se o grupo é fixo.' }, { status: 400 });
  }
  const name = String(body?.name ?? body?.title ?? 'Novo grupo').trim() || 'Novo grupo';
  const type = String(body?.type ?? body?.kind ?? 'trip').trim() || 'trip';

  const { data: divvy, error: divvyError } = await sb
    .from('divvies')
    .insert({ name, type, creatorid: user.id, description: typeof body?.description === 'string' ? body.description.trim() : null, ...(recurringRules && body?.is_fixed !== undefined ? { is_fixed: body.is_fixed } : {}) })
    .select('id,name,type,creatorid,createdat,isarchived,endedat,description')
    .maybeSingle();

  if (divvyError || !divvy) {
    return NextResponse.json({ ok: false, code: 'DB_ERROR', message: 'Não foi possível criar o grupo. Confira o cadastro e tente novamente.' }, { status: 500 });
  }

  // The database commits the group and both owner records together.
  return NextResponse.json({ ok: true, group: divvy }, { status: 201 });
}
