import { NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { attachmentWriteAccess } from '@/app/api/_utils/attachmentWriteAccess';
import { uuid } from '@/lib/recurrence';

export const dynamic = 'force-dynamic';

function jsonError(status: number, code: string, message: string, extra?: any) {
  return NextResponse.json({ ok: false, code, message, ...(extra ?? {}) }, { status });
}

export async function DELETE(
  _req: Request,
  ctx: { params: Promise<{ divvyId: string; expenseId: string; attachmentId: string }> }
) {
  const supabase = await createSupabaseServerClient();
  const { data: auth, error: authErr } = await supabase.auth.getUser();
  if (authErr || !auth?.user) {
    return jsonError(401, 'UNAUTHENTICATED', 'Entre novamente.');
  }

  const { divvyId, expenseId, attachmentId } = (await ctx.params);
  if (!uuid(divvyId) || !uuid(expenseId) || !uuid(attachmentId)) {
    return jsonError(400, 'BAD_REQUEST', 'Informe o grupo, a despesa e o comprovante.');
  }

  const access = await attachmentWriteAccess(supabase, auth.user.id, divvyId.toLowerCase(), expenseId.toLowerCase());
  if (access !== 200) {
    return jsonError(access, 'ATTACHMENT_WRITE_UNAVAILABLE', access === 409
      ? 'A despesa está bloqueada ou o período foi fechado.'
      : 'Não foi possível confirmar a permissão para alterar este comprovante.');
  }

  const { data: row, error: readErr } = await supabase
    .from('expense_attachments')
    .select('id,divvy_id,expense_id,storage_bucket,storage_path')
    .eq('id', attachmentId)
    .eq('divvy_id', divvyId)
    .eq('expense_id', expenseId)
    .maybeSingle();

  if (readErr) {
    return jsonError(500, 'DB_ERROR', 'Não foi possível consultar o comprovante.', { where: 'expense_attachments_get' });
  }
  if (!row) {
    return jsonError(404, 'NOT_FOUND', 'Comprovante não encontrado.');
  }

  const bucket = String((row as any).storage_bucket ?? 'expense-attachments');
  const path = String((row as any).storage_path ?? '');

  const prefix = `${divvyId.toLowerCase()}/${expenseId.toLowerCase()}/`;
  if (bucket !== 'expense-attachments' || !path.startsWith(prefix) || !/^[a-zA-Z0-9_.-]{1,150}$/.test(path.slice(prefix.length)) || ['.', '..'].includes(path.slice(prefix.length))) {
    return jsonError(409, 'ATTACHMENT_PATH_INVALID', 'O arquivo não está no local esperado. A remoção foi cancelada.');
  }

  {
    const { error: storageErr } = await supabase.storage.from(bucket).remove([path]);
    if (storageErr) {
      return jsonError(500, 'STORAGE_ERROR', 'Não foi possível remover o arquivo do comprovante.', { where: 'storage_remove' });
    }
  }

  const { data: deleted, error: delErr } = await supabase.from('expense_attachments').delete()
    .eq('id', attachmentId).eq('divvy_id', divvyId).eq('expense_id', expenseId).select('id').maybeSingle();
  if (delErr || (deleted as {id?:unknown} | null)?.id !== attachmentId.toLowerCase()) {
    return jsonError(500, 'DB_ERROR', 'Não foi possível remover o registro do comprovante.', { where: 'expense_attachments_delete' });
  }

  return NextResponse.json({ ok: true });
}
