import { NextResponse } from 'next/server';
import { slugify } from '@/app/api/_utils/divvy';
import { pickCategoriesSchema } from '@/app/api/_utils/categories-schema';
import { parseCategoryInput } from '@/lib/category-input';
import { catalogAccess, catalogError, catalogUnavailable, catalogUuid, privateHeaders, writeCatalogFailure } from '@/app/api/_utils/catalogAccess';
import { validCategory, matchingCategory, scopedCategory } from '@/app/api/_utils/categoryReceipts';

export const dynamic = 'force-dynamic';

type Context = { params: Promise<{ divvyId: string; categoryId: string }> };
export async function GET(_req: Request, ctx: Context) {
  try {
    const {divvyId,categoryId}=await ctx.params;
    const auth=await catalogAccess(divvyId);
    if (auth.error) return auth.error;
    if (!catalogUuid(categoryId)) return catalogError(400,'Categoria inválida.');
    const {supabase,group}=auth;
    const picked=await pickCategoriesSchema(supabase,group);
    if (!picked) return catalogUnavailable();
    const {data,error}=await supabase.from(picked.table).select('*')
      .eq(picked.divvyCol,group).eq(picked.idCol,categoryId.toLowerCase()).maybeSingle();
    if (error) return catalogUnavailable();
    if (data===null) return catalogError(404,'Categoria não encontrada.');
    if (!validCategory(data,picked,group,categoryId)) return catalogUnavailable();
    return NextResponse.json({ok:true,category:data,source:picked},{headers:privateHeaders});
  } catch { return catalogUnavailable(); }
}

export async function PATCH(req: Request, ctx: Context) {
  try {
    const {divvyId,categoryId}=await ctx.params;
    const auth=await catalogAccess(divvyId);
    if (auth.error) return auth.error;
    if (!catalogUuid(categoryId)) return catalogError(400,'Categoria inválida.');
    const {supabase,group}=auth;
    const input=parseCategoryInput(await req.json().catch(()=>null),'update',slugify);
    if (!input.ok) return catalogError(400,input.error);
    const picked=await pickCategoriesSchema(supabase,group,'update');
    if (!picked?.timeColumn) return catalogUnavailable();
    const patch={...input.value,[picked.timeColumn]:new Date().toISOString()};
    const {data,error}=await supabase.from(picked.table).update(patch)
      .eq(picked.divvyCol,group).eq(picked.idCol,categoryId.toLowerCase()).select('*').maybeSingle();
    if (error) return writeCatalogFailure(error);
    if (data===null) return catalogError(404,'Categoria não encontrada ou edição não permitida.');
    if (!matchingCategory(data,picked,group,input.value,categoryId)) return catalogUnavailable();
    return NextResponse.json({ok:true,category:data,source:picked},{headers:privateHeaders});
  } catch { return catalogUnavailable(); }
}

export async function DELETE(_req: Request, ctx: Context) {
  try {
    const {divvyId,categoryId}=await ctx.params;
    const auth=await catalogAccess(divvyId);
    if (auth.error) return auth.error;
    if (!catalogUuid(categoryId)) return catalogError(400,'Categoria inválida.');
    const {supabase,group}=auth;
    const picked=await pickCategoriesSchema(supabase,group);
    if (!picked) return catalogUnavailable();
    const {data,error}=await supabase.from(picked.table).delete()
      .eq(picked.divvyCol,group).eq(picked.idCol,categoryId.toLowerCase()).select('*').maybeSingle();
    if (error) return writeCatalogFailure(error);
    if (data===null) return catalogError(404,'Categoria não encontrada ou exclusão não permitida.');
    if (!scopedCategory(data,picked,group,categoryId)) return catalogUnavailable();
    return NextResponse.json({ok:true},{headers:privateHeaders});
  } catch { return catalogUnavailable(); }
}
