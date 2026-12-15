import { NextResponse } from 'next/server';
import { requireUser } from '@/app/api/_utils/supabase';
import { requireMemberOrCreator } from '@/app/api/_utils/divvy';
import { uuid } from '@/lib/recurrence';

const isInt4 = (n: unknown): n is number =>
  typeof n === 'number' && Number.isInteger(n) && n >= -2147483648 && n <= 2147483647;
const fail = (status: number, error: string) => NextResponse.json({ok:false,error},{status});

export async function POST(req: Request, ctx: { params: Promise<{ divvyId: string }> }) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  const { divvyId } = await ctx.params;
  if (!uuid(divvyId)) return fail(400,'Grupo inválido.');
  const permission = await requireMemberOrCreator(auth.supabase, divvyId, auth.user.id);
  if (!permission.ok) return permission.error;
  const input = await req.json().catch(() => null);
  if (!input || !uuid(input.firstId) || !uuid(input.secondId)
      || input.firstId.toLowerCase() === input.secondId.toLowerCase()
      || !isInt4(input.firstOrder) || !isInt4(input.secondOrder)) {
    return fail(400,'Informe duas categorias diferentes e suas ordens atuais.');
  }
  const { error } = await auth.supabase.rpc('divvy_swap_category_order', {
    p_group:divvyId, p_a:input.firstId, p_b:input.secondId,
    p_expected_a:input.firstOrder, p_expected_b:input.secondOrder,
  });
  if (error?.code === '40001') return fail(409,'A ordem mudou ou há um empate. A lista será recarregada.');
  if (error?.code === '42501') return fail(403,'Você não pode reordenar essas categorias.');
  if (error?.code === '22023') return fail(400,'Não foi possível validar as posições.');
  if (error?.code === 'PGRST202') return fail(503,'A reordenação está temporariamente indisponível.');
  if (error) return fail(500,'Não foi possível reordenar. Recarregue e confira a ordem.');
  return NextResponse.json({ok:true});
}
