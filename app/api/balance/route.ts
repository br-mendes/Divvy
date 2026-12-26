import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

// O endpoint legado não calcula dados. Nunca retornar um recibo fictício.
function unavailable() {
  return NextResponse.json(
    { ok: false, error: 'A rota legada de saldo está indisponível. Consulte os saldos do grupo.' },
    { status: 501, headers: { 'Cache-Control': 'private, no-store' } },
  );
}
export const GET = unavailable;
export const POST = unavailable;
export const PUT = unavailable;
export const PATCH = unavailable;
export const DELETE = unavailable;
