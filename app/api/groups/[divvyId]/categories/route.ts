import { NextResponse } from 'next/server';

import { requireUser } from '@/app/api/_utils/supabase';
import { requireMemberOrCreator, slugify } from '@/app/api/_utils/divvy';
import { pickCategoriesSchema } from '@/app/api/_utils/categories-schema';
import { parseCategoryInput } from '@/lib/category-input';

export const dynamic = 'force-dynamic';

export async function GET(_req: Request, ctx: { params: Promise<{ divvyId: string }> }) {
  const auth = await requireUser();
  if (auth.error) return auth.error;

  const { supabase, user } = auth;
  const divvyId = (await ctx.params).divvyId;

  const perm = await requireMemberOrCreator(supabase, divvyId, user.id);
  if (!perm.ok) return perm.error;

  const picked = await pickCategoriesSchema(supabase, 'list');
  if (!picked?.timeColumn) {
    return NextResponse.json({ ok: false, error: 'Não foi possível encontrar a tabela de categorias.' }, { status: 500 });
  }

  const { data, error } = await supabase
    .from(picked.table)
    .select('*')
    .eq(picked.divvyCol, divvyId)
    .order('sortorder', { ascending: true })
    .order(picked.timeColumn, { ascending: true });

  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, divvyId, categories: data ?? [], source: picked });
}

export async function POST(req: Request, ctx: { params: Promise<{ divvyId: string }> }) {
  const auth = await requireUser();
  if (auth.error) return auth.error;

  const { supabase, user } = auth;
  const divvyId = (await ctx.params).divvyId;

  const perm = await requireMemberOrCreator(supabase, divvyId, user.id);
  if (!perm.ok) return perm.error;

  const input = parseCategoryInput(await req.json().catch(() => null), 'create', slugify);
  if (!input.ok) return NextResponse.json({ ok: false, error: input.error }, { status: 400 });

  const picked = await pickCategoriesSchema(supabase);
  if (!picked) {
    return NextResponse.json({ ok: false, error: 'No categories table found.' }, { status: 500 });
  }

  const payload = { ...input.value, [picked.divvyCol]: divvyId };

  const { data, error } = await supabase.from(picked.table).insert(payload).select('*').single();
  if (error || !data) return NextResponse.json({ ok: false, error: error?.message ?? 'Não foi possível criar a categoria.' }, { status: 500 });
  return NextResponse.json({ ok: true, category: data, source: picked });
}
