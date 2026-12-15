import { expenseCsvFilename, expenseCsvHeader, expenseCsvLine, exportPeriod } from '@/lib/expenseCsv';
import { uuid } from '@/lib/recurrence';
import { expenseClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';
const noStore = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' };
const selection = 'id,date,description,category,amount,currency,locked';
const maxRows = 5000;
const maxBytes = 4 * 1024 * 1024;
const pageSize = 200;

function failure(status: number, message: string) {
  return Response.json({ ok: false, message }, { status, headers: noStore });
}

export async function GET(req: Request, { params }: { params: Promise<{ divvyId: string }> }) {
  const db = await expenseClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user) return failure(401, 'Entre novamente para exportar as despesas.');
  const { divvyId } = await params;
  if (!uuid(divvyId)) return failure(400, 'Grupo inválido.');
  const membership = await db.from('divvy_members').select('user_id')
    .eq('divvy_id', divvyId).eq('user_id', user.id).maybeSingle();
  if (membership.error) return failure(503, 'Não foi possível verificar o acesso ao grupo.');
  if (!membership.data) return failure(403, 'Acesso restrito aos integrantes do grupo.');

  const period = exportPeriod(new URL(req.url).searchParams);
  if (!period) return failure(400, 'Período inválido. Confira as datas de início e fim.');
  const countQuery = () => {
    let q = db.from('expenses').select('id', { count: 'exact', head: true }).eq('divvyid', divvyId);
    if (period.from) q = q.gte('date', period.from);
    if (period.to) q = q.lte('date', period.to);
    return q;
  };
  const { count, error } = await countQuery();
  const incomplete = () => failure(503, 'Não foi possível exportar todas as despesas. Tente novamente.');
  const tooLarge = () => failure(413, 'Este período tem muitas despesas. Selecione um período menor e tente novamente.');
  if (error || typeof count !== 'number' || !Number.isSafeInteger(count) || count < 0) return incomplete();
  if (count > maxRows) return tooLarge();
  const output: { id: string; date: string | null; csv: string }[] = [];
  let cursor: string | null = null;
  let bytes = Buffer.byteLength(expenseCsvHeader);
  while (output.length < count) {
    let query = db.from('expenses').select(selection)
      .eq('divvyid', divvyId).order('id').limit(pageSize);
    if (cursor) query = query.gt('id', cursor);
    if (period.from) query = query.gte('date', period.from);
    if (period.to) query = query.lte('date', period.to);
    const page = await query;
    if (page.error || !Array.isArray(page.data) || page.data.length === 0
        || page.data.length > pageSize || output.length + page.data.length > count) return incomplete();
    for (const row of page.data) {
      if (!row || typeof row.id !== 'string' || !row.id.trim() || (cursor && row.id <= cursor)) return incomplete();
      cursor = row.id;
      let csv: string;
      try { csv = expenseCsvLine(row); } catch { return incomplete(); }
      bytes += Buffer.byteLength(csv);
      if (bytes > maxBytes) return tooLarge();
      output.push({ id: row.id, date: row.date, csv });
    }
  }
  const finalCount = await countQuery();
  if (finalCount.error || finalCount.count !== count) return incomplete();

  output.sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '') || a.id.localeCompare(b.id));
  return new Response(expenseCsvHeader + output.map(row => row.csv).join(''), {
    headers: {
      ...noStore,
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${expenseCsvFilename(divvyId,period)}"`,
    },
  });
}
