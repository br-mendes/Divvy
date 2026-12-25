import { NextResponse } from 'next/server';
import { requireUser } from '@/app/api/_utils/supabase';
import { requireMemberOrCreator } from '@/app/api/_utils/divvy';
import { confirmsPeriodChange } from '@/lib/periodPanel';
import { uuid } from '@/lib/recurrence';

export const dynamic = 'force-dynamic';

export async function POST(_req: Request, ctx: { params: Promise<{ divvyId: string; periodId: string }> }) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  const { supabase, user } = auth;
  const { divvyId, periodId } = await ctx.params;
  if (!uuid(divvyId) || !uuid(periodId))
    return NextResponse.json({ ok: false, error: 'Grupo ou período inválido.' }, { status: 400 });
  const perm = await requireMemberOrCreator(supabase, divvyId, user.id);
  if (!perm.ok) return perm.error;
  if (!perm.isAdmin) return NextResponse.json({ ok: false, error: 'Apenas administradores podem alterar o período.' }, { status: 403 });

  const id = periodId.toLowerCase();
  const { data, error } = await supabase.rpc('divvy_change_period', {
    p_group: divvyId, p_action: 'reopen', p_period: id,
  });
  if (error?.code === '42501') return NextResponse.json({ ok: false }, { status: 403 });
  if (error?.code === 'P0002') return NextResponse.json({ ok: false }, { status: 404 });
  if (error?.code === 'P0001' || error?.code === '55P03')
    return NextResponse.json({ ok: false, error: 'Recarregue o histórico e tente de novo.' }, { status: 409 });
  const receipt = { ok: true, period: data };
  if (error || data?.divvyid !== divvyId.toLowerCase() || !confirmsPeriodChange(receipt, {status:'open',id}))
    return NextResponse.json({ ok: false, error: 'Não foi possível confirmar a reabertura.' }, { status: 500 });
  return NextResponse.json(receipt);
}
