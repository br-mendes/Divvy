import {attachmentShapes,attachmentColumns,attachmentRow,scopedAttachmentPath,attachmentColumnMismatch,confirmedStorageRemoval} from '../catalog';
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

  let resolved:{shape:typeof attachmentShapes[number]; bucket:string; path:string}|undefined;
  for (const shape of attachmentShapes) {
    const {data,error}=await supabase.from('expense_attachments').select(attachmentColumns(shape))
      .eq('id',attachmentId).eq(shape.group,divvyId).eq(shape.expense,expenseId).maybeSingle();
    if(attachmentColumnMismatch(error)) continue;
    if(error) return jsonError(500,'DB_ERROR','Não foi possível consultar o comprovante.');
    if(!data) return jsonError(404,'NOT_FOUND','Comprovante não encontrado.');
    const row=attachmentRow(shape,data as unknown as Record<string,unknown>);
    if(typeof row.bucket!=='string'||typeof row.path!=='string'||!scopedAttachmentPath(row.bucket,row.path,divvyId.toLowerCase(),expenseId.toLowerCase(),false)) {
      return jsonError(409,'ATTACHMENT_PATH_INVALID','O arquivo não está no local esperado.');
    }
    resolved={shape,bucket:row.bucket,path:row.path};break;
  }
  if(!resolved) return jsonError(500,'DB_ERROR','Não foi possível consultar o comprovante.');
  const {shape,bucket,path}=resolved;

  {
    const { data: removed, error: storageErr } = await supabase.storage.from(bucket).remove([path]);
    if (storageErr || !confirmedStorageRemoval(removed,path)) {
      return jsonError(500, 'STORAGE_ERROR', 'Não foi possível remover o arquivo do comprovante.', { where: 'storage_remove' });
    }
  }

  const { data: deleted, error: delErr } = await supabase.from('expense_attachments').delete()
    .eq('id', attachmentId).eq(shape.group, divvyId).eq(shape.expense, expenseId).select('id').maybeSingle();
  if (delErr || (deleted as {id?:unknown} | null)?.id !== attachmentId.toLowerCase()) {
    return jsonError(500, 'DB_ERROR', 'Não foi possível remover o registro do comprovante.', { where: 'expense_attachments_delete' });
  }

  return NextResponse.json({ ok: true });
}
