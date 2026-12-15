import { NextResponse } from 'next/server';

import { requireUser } from '@/app/api/_utils/supabase';
import { requireMemberOrCreator, slugify } from '@/app/api/_utils/divvy';
import { pickCategoriesSchema } from '@/app/api/_utils/categories-schema';
import { parseCategoryInput } from '@/lib/category-input';

export const dynamic = 'force-dynamic';

export async function GET(_req: Request, ctx: { params: Promise<{ divvyId: string; categoryId: string }> }) {
  const auth = await requireUser();
  if (auth.error) return auth.error;

  const { supabase, user } = auth;
  const { divvyId, categoryId } = (await ctx.params);

  const perm = await requireMemberOrCreator(supabase, divvyId, user.id);
  if (!perm.ok) return perm.error;

  const picked = await pickCategoriesSchema(supabase);
  if (!picked) return NextResponse.json({ ok: false, error: 'No categories table found.' }, { status: 500 });

  const { data, error } = await supabase
    .from(picked.table)
    .select('*')
    .eq(picked.divvyCol, divvyId)
    .eq(picked.idCol, categoryId)
    .maybeSingle();

  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ ok: false, error: 'Not found' }, { status: 404 });
  return NextResponse.json({ ok: true, category: data, source: picked });
}

export async function PATCH(req: Request, ctx: { params: Promise<{ divvyId: string; categoryId: string }> }) {
  const auth = await requireUser();
  if (auth.error) return auth.error;

  const { supabase, user } = auth;
  const { divvyId, categoryId } = (await ctx.params);

  const perm = await requireMemberOrCreator(supabase, divvyId, user.id);
  if (!perm.ok) return perm.error;

  const input = parseCategoryInput(await req.json().catch(() => null), 'update', slugify);
  if (!input.ok) return NextResponse.json({ ok: false, error: input.error }, { status: 400 });

  const picked = await pickCategoriesSchema(supabase, 'update');
  if (!picked?.timeColumn) return NextResponse.json({ ok: false, error: 'No categories table found.' }, { status: 500 });

  const patch = { ...input.value, [picked.timeColumn]: new Date().toISOString() };

  const { data, error } = await supabase
    .from(picked.table)
    .update(patch)
    .eq(picked.divvyCol, divvyId)
    .eq(picked.idCol, categoryId)
    .select('*')
    .maybeSingle();

  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ ok: false, error: 'Categoria não encontrada ou edição não permitida.' }, { status: 404 });
  return NextResponse.json({ ok: true, category: data, source: picked });
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ divvyId: string; categoryId: string }> }) {
  const auth = await requireUser();
  if (auth.error) return auth.error;

  const { supabase, user } = auth;
  const { divvyId, categoryId } = (await ctx.params);

  const perm = await requireMemberOrCreator(supabase, divvyId, user.id);
  if (!perm.ok) return perm.error;

  const picked = await pickCategoriesSchema(supabase);
  if (!picked) return NextResponse.json({ ok: false, error: 'No categories table found.' }, { status: 500 });

  const { data, error } = await supabase
    .from(picked.table)
    .delete()
    .eq(picked.divvyCol, divvyId)
    .eq(picked.idCol, categoryId)
    .select(picked.idCol)
    .maybeSingle();

  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ ok: false, error: 'Categoria não encontrada ou exclusão não permitida.' }, { status: 404 });
  return NextResponse.json({ ok: true });
}
