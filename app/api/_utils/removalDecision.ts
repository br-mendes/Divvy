import { NextResponse } from 'next/server';

export function failure(status: number, error: string) {
  return NextResponse.json({ok: false, error}, {status, headers: {'Cache-Control': 'private, no-store'}});
}

// A rejection is only confirmed for an actually updated pending row.
// Matching filters in the UPDATE prevent racing decisions from overwriting one another.
export async function rejectRemoval(supabase: any, groupId: string, requestId: string, userId: string, note?: string | null) {
  const now = new Date().toISOString();
  const patch = {status: 'rejected', decided_by: userId, decidedat: now, updatedat: now,
    ...(note !== undefined ? {note} : {})};
  try {
    const {data, error} = await supabase.from('divvy_requests').update(patch)
      .eq('divvyid', groupId).eq('id', requestId).eq('type', 'remove_member').eq('status', 'pending')
      .select('id,divvyid,type,status,decided_by').maybeSingle();
    if (error?.code === '22P02') return failure(400, 'Solicitação inválida.');
    if (error?.code === '55P03') return failure(409, 'O grupo está sendo alterado. Confira o pedido antes de tentar novamente.');
    if (error?.code === '42501') return failure(403, 'Não foi possível autorizar esta decisão.');
    if (error) return failure(503, 'Não foi possível confirmar a decisão. Confira o pedido antes de tentar novamente.');
    if (!data) return failure(409, 'Não há uma solicitação pendente disponível para esta decisão.');
    if (data.id !== requestId.toLowerCase() || data.divvyid !== groupId.toLowerCase()
        || data.type !== 'remove_member' || data.status !== 'rejected' || data.decided_by !== userId.toLowerCase()) {
      return failure(503, 'Não foi possível confirmar a decisão. Confira o pedido antes de tentar novamente.');
    }
    return NextResponse.json({ok: true, request: data}, {headers: {'Cache-Control': 'private, no-store'}});
  } catch {
    return failure(503, 'Não foi possível confirmar a decisão. Confira o pedido antes de tentar novamente.');
  }
}
