import {attachmentShapes,attachmentColumns,attachmentRow,scopedAttachmentPath,attachmentColumnMismatch} from '../../catalog';
import { NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';
const noStore = { 'Cache-Control': 'private, no-store' };

function jsonError(status: number, code: string, message: string, extra?: any) {
  return NextResponse.json({ ok: false, code, message, ...(extra ?? {}) }, { status, headers: noStore });
}

export async function GET(
  _req: Request,
  ctx: { params: Promise<{ divvyId: string; expenseId: string; attachmentId: string }> }
) {
  const supabase = await createSupabaseServerClient();
  const { data: auth, error: authErr } = await supabase.auth.getUser();
  if (authErr || !auth?.user) {
    return jsonError(401, 'UNAUTHENTICATED', 'Entre novamente.');
  }

  const { divvyId, expenseId, attachmentId } = (await ctx.params);
  if (!divvyId || !expenseId || !attachmentId) {
    return jsonError(400, 'BAD_REQUEST', 'Informe o grupo, a despesa e o comprovante.');
  }

  let resolved:{shape:typeof attachmentShapes[number]; bucket:string; path:string}|undefined;
  for (const shape of attachmentShapes) {
    const {data,error}=await supabase.from('expense_attachments').select(attachmentColumns(shape))
      .eq('id',attachmentId).eq(shape.group,divvyId).eq(shape.expense,expenseId).maybeSingle();
    if(attachmentColumnMismatch(error)) continue;
    if(error) return jsonError(500,'DB_ERROR','Não foi possível consultar o comprovante.');
    if(!data) return jsonError(404,'NOT_FOUND','Comprovante não encontrado.');
    const row=attachmentRow(shape,data as unknown as Record<string,unknown>);
    if(typeof row.bucket!=='string'||typeof row.path!=='string'||!scopedAttachmentPath(row.bucket,row.path,divvyId.toLowerCase(),expenseId.toLowerCase(),true)) {
      return jsonError(409,'ATTACHMENT_PATH_INVALID','O arquivo não está no local esperado.');
    }
    resolved={shape,bucket:row.bucket,path:row.path};break;
  }
  if(!resolved) return jsonError(500,'DB_ERROR','Não foi possível consultar o comprovante.');
  const {bucket,path}=resolved;

  const expiresIn = 60 * 5;
  const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, expiresIn);
  if (error || !data?.signedUrl) {
    return jsonError(500, 'STORAGE_ERROR', 'Não foi possível gerar o link do comprovante.');
  }

  return NextResponse.json({ ok: true, url: data.signedUrl, expiresIn }, { headers: noStore });
}
