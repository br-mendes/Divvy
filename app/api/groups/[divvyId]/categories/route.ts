import { NextResponse } from 'next/server';
import { slugify } from '@/app/api/_utils/divvy';
import { pickCategoriesSchema } from '@/app/api/_utils/categories-schema';
import { parseCategoryInput } from '@/lib/category-input';
import { catalogAccess, catalogError, catalogLimit, catalogUnavailable, exactCatalogRows, privateHeaders, writeCatalogFailure } from '@/app/api/_utils/catalogAccess';
import { validCategory, matchingCategory } from '@/app/api/_utils/categoryReceipts';

export const dynamic = 'force-dynamic';

export async function GET(_req: Request, ctx: { params: Promise<{ divvyId: string }> }) {
  try {
    const {divvyId}=await ctx.params;
    const auth=await catalogAccess(divvyId);
    if (auth.error) return auth.error;
    const {supabase,group}=auth;
    const picked=await pickCategoriesSchema(supabase,group,'list');
    if (!picked?.timeColumn) return catalogUnavailable();

    const {data,count,error}=await supabase.from(picked.table).select('*',{count:'exact'})
      .eq(picked.divvyCol,group).order('sortorder',{ascending:true})
      .order(picked.timeColumn,{ascending:true}).order('id',{ascending:true}).limit(catalogLimit);
    if (error || !exactCatalogRows(data,count)) return catalogUnavailable();
    const ids=new Set<string>();
    for (const row of data) {
      if (!validCategory(row,picked,group) || ids.has(row.id.toLowerCase())) return catalogUnavailable();
      ids.add(row.id.toLowerCase());
    }
    return NextResponse.json({ok:true,divvyId,categories:data,source:picked},{headers:privateHeaders});
  } catch { return catalogUnavailable(); }
}

export async function POST(req: Request, ctx: { params: Promise<{ divvyId: string }> }) {
  try {
    const auth=await catalogAccess((await ctx.params).divvyId);
    if (auth.error) return auth.error;
    const {supabase,group}=auth;
    const input=parseCategoryInput(await req.json().catch(()=>null),'create',slugify);
    if (!input.ok) return catalogError(400,input.error);
    const picked=await pickCategoriesSchema(supabase,group);
    if (!picked) return catalogUnavailable();
    const payload={...input.value,[picked.divvyCol]:group};
    const {data,error}=await supabase.from(picked.table).insert(payload).select('*').single();
    if (error) return writeCatalogFailure(error);
    if (!matchingCategory(data,picked,group,input.value)) return catalogUnavailable();
    return NextResponse.json({ok:true,category:data,source:picked},{headers:privateHeaders});
  } catch { return catalogUnavailable(); }
}
