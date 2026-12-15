import { NextResponse } from 'next/server';
import { requireUser } from '@/app/api/_utils/supabase';
import { requireMemberOrCreator } from '@/app/api/_utils/divvy';
import { confirmsPeriodChange, historicalPeriodRange } from '@/lib/periodPanel';
import { uuid } from '@/lib/recurrence';

export const dynamic = 'force-dynamic';

export async function POST(req: Request, ctx: { params: Promise<{ divvyId: string }> }) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  const { supabase, user } = auth;
  const { divvyId } = await ctx.params;
  if (!uuid(divvyId)) return NextResponse.json({ ok: false, error: 'Grupo inválido.' }, { status: 400 });
  const perm = await requireMemberOrCreator(supabase, divvyId, user.id);
  if (!perm.ok) return perm.error;
  if (!perm.isAdmin) return NextResponse.json({ ok: false, error: 'Apenas administradores podem alterar o período.' }, { status: 403 });

  const body = await req.json().catch(() => null);
  const range = historicalPeriodRange(body?.from, body?.to);
  if (!range) return NextResponse.json({ ok: false, error: 'Informe um intervalo válido.' }, { status: 400 });

  const { data, error } = await supabase.rpc('divvy_change_period', {
    p_group: divvyId, p_action: 'close', p_from: range.from, p_to: range.to,
  });
  if (error?.code === '42501') return NextResponse.json({ ok: false }, { status: 403 });
  if (error?.code === '22023') return NextResponse.json({ ok: false }, { status: 400 });
  if (error?.code === 'P0001' || error?.code === '55P03')
    return NextResponse.json({ ok: false, error: 'Confira o intervalo e recarregue o histórico.' }, { status: 409 });
  const receipt = { ok: true, period: data };
  if (error || data?.divvyid !== divvyId.toLowerCase() || !confirmsPeriodChange(receipt, {status:'closed',range}))
    return NextResponse.json({ ok: false, error: 'Não foi possível confirmar o fechamento.' }, { status: 500 });
  return NextResponse.json(receipt);
}
