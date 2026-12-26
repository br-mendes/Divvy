import { expenseCsvFilename, expenseCsvHeader, expenseCsvLine, exportPeriod } from '@/lib/expenseCsv';
import { uuid } from '@/lib/recurrence';
import { expenseClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';
const noStore = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' };
const maxRows = 5000;
const maxBytes = 4 * 1024 * 1024;

function failure(status: number, message: string) {
  return Response.json({ ok: false, message }, { status, headers: noStore });
}

const incomplete = () => failure(503, 'Não foi possível exportar todas as despesas. Tente novamente.');
const tooLarge = () => failure(413, 'Este período tem muitas despesas. Selecione um período menor e tente novamente.');
const denied = () => failure(403, 'Acesso restrito aos integrantes do grupo.');
const object = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);
const nullableText = (v: unknown): v is string | null => v === null || typeof v === 'string';

function validDate(v: unknown, period: NonNullable<ReturnType<typeof exportPeriod>>): v is string | null {
  if (v === null) return !period.from && !period.to;
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:[+-]\d{2}:\d{2})?)?$/.test(v)) return false;
  const day = v.slice(0, 10);
  if (!exportPeriod(new URLSearchParams({ from: day }))) return false;
  if (v.length > 10 && (!Number.isFinite(Date.parse(v + (/[+-]\d{2}:\d{2}$/.test(v) ? '' : 'Z'))) ||
      ((period.from || period.to) && /[+-]\d{2}:\d{2}$/.test(v)))) return false;
  // A timestamp without timezone represents its civil date; no timezone conversion.
  return (!period.from || day >= period.from) && (!period.to || day <= period.to);
}

export async function GET(req: Request, { params }: { params: Promise<{ divvyId: string }> }) {
  try {
    const db = await expenseClient();
    const { data: { user } } = await db.auth.getUser();
    if (!user) return failure(401, 'Entre novamente para exportar as despesas.');
    const { divvyId } = await params;
    if (!uuid(divvyId)) return failure(400, 'Grupo inválido.');
    const group = divvyId.toLowerCase();
    const period = exportPeriod(new URL(req.url).searchParams);
    if (!period) return failure(400, 'Período inválido. Confira as datas de início e fim.');

    const { data, error } = await db.rpc('divvy_expense_csv_snapshot', {p_group: group, p_from: period.from, p_to: period.to});
    if (error?.code === 'P1491') return denied();
    if (error?.code === 'P1490') return tooLarge();
    if (error?.code === 'P1492') return failure(503, 'O formato das datas não permite exportar este período com segurança.');
    if (error || !object(data) || data.divvyId !== group || data.userId !== user.id ||
        data.from !== period.from || data.to !== period.to ||
        typeof data.count !== 'number' || !Number.isSafeInteger(data.count) || data.count < 0) return incomplete();
    if (data.count > maxRows) return tooLarge();
    if (!Array.isArray(data.rows) || data.rows.length !== data.count) return incomplete();

    const lines: string[] = [];
    const seen = new Set<string>();
    let bytes = Buffer.byteLength(expenseCsvHeader);
    for (const row of data.rows) {
      if (!object(row) || !uuid(row.id) || row.id !== row.id.toLowerCase() || seen.has(row.id) ||
          row.divvyid !== group || !validDate(row.date, period) || !nullableText(row.description) ||
          !nullableText(row.category) || !nullableText(row.amount) || !nullableText(row.currency) ||
          (row.locked !== null && typeof row.locked !== 'boolean')) return incomplete();
      seen.add(row.id);
      const line = expenseCsvLine({
        id: row.id, date: row.date, description: row.description, category: row.category,
        amount: row.amount, currency: row.currency, locked: row.locked
      });
      bytes += Buffer.byteLength(line);
      if (bytes > maxBytes) return tooLarge();
      lines.push(line);
    }
    return new Response(expenseCsvHeader + lines.join(''), {
      headers: {
        ...noStore,
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${expenseCsvFilename(group,period)}"`,
      },
    });
  } catch {
    return incomplete();
  }
}
