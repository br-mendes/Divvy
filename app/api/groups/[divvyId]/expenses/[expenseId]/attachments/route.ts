import {attachmentShapes,attachmentColumns,attachmentRow,scopedAttachmentPath,attachmentColumnMismatch} from './catalog';
import { NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { attachmentWriteAccess } from '@/app/api/_utils/attachmentWriteAccess';
import { uuid } from '@/lib/recurrence';

export const dynamic = 'force-dynamic';

function asString(v: unknown) {
  return typeof v === 'string' ? v : '';
}

function jsonError(status: number, code: string, message: string, extra?: any) {
  return NextResponse.json({ ok: false, code, message, ...(extra ?? {}) }, { status });
}

export async function GET(_req: Request, ctx: { params: Promise<{ divvyId: string; expenseId: string }> }) {
  const supabase = await createSupabaseServerClient();
  const { data: auth, error: authErr } = await supabase.auth.getUser();
  if (authErr || !auth?.user) {
    return jsonError(401, 'UNAUTHENTICATED', 'Entre novamente.');
  }

  const divvyId = (await ctx.params).divvyId;
  const expenseId = (await ctx.params).expenseId;
  if (!divvyId || !expenseId) {
    return jsonError(400, 'BAD_REQUEST', 'Informe o grupo e a despesa.');
  }

  for (const shape of attachmentShapes) {
    const {data,error}=await supabase.from('expense_attachments').select(attachmentColumns(shape))
      .eq(shape.group,divvyId).eq(shape.expense,expenseId).order(shape.created,{ascending:false});
    if (attachmentColumnMismatch(error)) continue;
    if(error) break;
    const attachments=(data??[]).map(r=>attachmentRow(shape,r as unknown as Record<string,unknown>))
      .filter(row=>scopedAttachmentPath(row.bucket,row.path,divvyId.toLowerCase(),expenseId.toLowerCase()));
    return NextResponse.json({ok:true,attachments},{headers:{'Cache-Control':'private, no-store'}});
  }
  return jsonError(500,'DB_ERROR','Não foi possível listar os comprovantes.');
}

export async function POST(req: Request, ctx: { params: Promise<{ divvyId: string; expenseId: string }> }) {
  const supabase = await createSupabaseServerClient();
  const { data: auth, error: authErr } = await supabase.auth.getUser();
  if (authErr || !auth?.user) {
    return jsonError(401, 'UNAUTHENTICATED', 'Entre novamente.');
  }

  const divvyId = (await ctx.params).divvyId;
  const expenseId = (await ctx.params).expenseId;
  if (!uuid(divvyId) || !uuid(expenseId)) {
    return jsonError(400, 'BAD_REQUEST', 'Informe o grupo e a despesa.');
  }

  const access = await attachmentWriteAccess(supabase, auth.user.id, divvyId.toLowerCase(), expenseId.toLowerCase());
  if (access !== 200) {
    return jsonError(access, 'ATTACHMENT_WRITE_UNAVAILABLE', access === 409
      ? 'A despesa está bloqueada ou o período foi fechado.'
      : 'Não foi possível confirmar a permissão para alterar este comprovante.');
  }

  let body: any = {};
  try {
    body = await req.json();
  } catch {
    body = {};
  }

  const bucket = asString(body?.bucket) || 'expense-attachments';
  const path = asString(body?.path);
  const filename = (asString(body?.filename) || null) as string | null;
  const mimetype = (asString(body?.mimetype) || null) as string | null;
  const sizebytesRaw = body?.sizebytes;
  const sizebytes = typeof sizebytesRaw === 'number' && Number.isFinite(sizebytesRaw) ? sizebytesRaw : null;

  if (!path) {
    return jsonError(400, 'BAD_REQUEST', 'Informe o arquivo do comprovante.');
  }
  if (bucket !== 'expense-attachments') {
    return jsonError(400, 'BAD_REQUEST', 'Local de armazenamento inválido.');
  }
  if (!scopedAttachmentPath(bucket,path,divvyId.toLowerCase(),expenseId.toLowerCase(),false)) {
    return jsonError(400, 'BAD_REQUEST', 'O comprovante não pertence à despesa informada.');
  }

  const stored = await supabase.storage.from(bucket).exists(path).catch(()=>null);
  if (!stored || stored.error || stored.data !== true)
    return jsonError(409,'ATTACHMENT_OBJECT_UNCONFIRMED','O armazenamento não confirmou o arquivo.');
  for(const shape of attachmentShapes) {
    // Identify the shape by a scoped read before attempting any write.
    const probe=await supabase.from('expense_attachments').select(attachmentColumns(shape))
      .eq(shape.group,divvyId).eq(shape.expense,expenseId).limit(1);
    if(attachmentColumnMismatch(probe.error)) continue;
    if(probe.error) break;
    // Runtime probe validates both historical catalogs; the generated type covers neither dynamic projection.
    const payload={
      [shape.group]:divvyId,[shape.expense]:expenseId,[shape.bucket]:bucket,[shape.path]:path,
      [shape.filename]:filename,[shape.mime]:mimetype,[shape.bytes]:sizebytes,[shape.actor]:auth.user.id,
    };
    const {data,error}=await supabase.from('expense_attachments').insert(payload as never).select(attachmentColumns(shape)).single();
    if(!error&&data) return NextResponse.json({ok:true,attachment:attachmentRow(shape,data as unknown as Record<string,unknown>)},{status:201});
    break;
  }
  return jsonError(500,'DB_ERROR','Não foi possível vincular o comprovante à despesa.');
}
