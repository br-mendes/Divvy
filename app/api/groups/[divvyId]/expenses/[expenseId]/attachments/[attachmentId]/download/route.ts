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

  const { data: row, error: readErr } = await supabase
    .from('expense_attachments')
    .select('id,storage_bucket,storage_path')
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
  if (!bucket || !path) {
    return jsonError(500, 'DB_ERROR', 'Comprovante indisponível para download.');
  }

  const expiresIn = 60 * 5;
  const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, expiresIn);
  if (error || !data?.signedUrl) {
    return jsonError(500, 'STORAGE_ERROR', 'Não foi possível gerar o link do comprovante.');
  }

  return NextResponse.json({ ok: true, url: data.signedUrl, expiresIn }, { headers: noStore });
}
