import { NextResponse } from 'next/server';
import { requireUser } from '@/app/api/_utils/supabase';
import { requireMemberOrCreator } from '@/app/api/_utils/divvy';

export const privateHeaders = {'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
export const catalogError = (status: number, error: string) => NextResponse.json({ok:false,error},{status,headers:privateHeaders});
export const catalogUnavailable = () => catalogError(503, 'Não foi possível confirmar esta operação. Recarregue os dados antes de tentar novamente.');
export const catalogUuid = (value: unknown): value is string => typeof value === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
export const catalogLimit = 1000;
export function exactCatalogRows(data: unknown, count: unknown): data is any[] {
  return Array.isArray(data) && typeof count==='number' && Number.isSafeInteger(count) &&
    count>=0 && count===data.length && count<=catalogLimit;
}

export async function catalogAccess(rawGroup: string) {
  const auth = await requireUser();
  if (auth.error) return {error:auth.error.status===401 ? catalogError(401,'Entre novamente para continuar.') : catalogUnavailable()};
  if (!catalogUuid(rawGroup)) return {error:catalogError(400,'Grupo inválido.')};
  const group=rawGroup.toLowerCase(), {supabase,user}=auth;
  const perm=await requireMemberOrCreator(supabase,group,user.id);
  if (!perm.ok) {
    const status=perm.error.status;
    return {error:status===403 ? catalogError(403,'Você não tem acesso a este grupo.')
      : status===404 ? catalogError(404,'Grupo não encontrado.') : catalogUnavailable()};
  }
  return {supabase, group, error:null};
}

export function writeCatalogFailure(error: any) {
  if (error?.code==='42501') return catalogError(403,'Você não tem permissão para executar esta ação.');
  if (error?.code==='23505') return catalogError(409,'Já existe uma categoria com este nome ou identificador no grupo.');
  if (error?.code==='23503') return catalogError(409,'Esta categoria possui vínculos e a operação não foi concluída.');
  if (error?.code==='55P03') return catalogError(409,'O grupo está sendo alterado. Confira os dados antes de tentar novamente.');
  return catalogUnavailable();
}
