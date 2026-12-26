import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

// Esta rota não executa a operação prometida. Não emitir um recibo fictício.
function unavailable() {
  return NextResponse.json(
    { ok: false, error: 'A consulta administrativa global de solicitações está indisponível. Consulte os pedidos nos grupos autorizados.' },
    { status: 501, headers: { 'Cache-Control': 'private, no-store' } },
  );
}
export const GET = unavailable;
export const POST = unavailable;
export const PUT = unavailable;
export const PATCH = unavailable;
export const DELETE = unavailable;
