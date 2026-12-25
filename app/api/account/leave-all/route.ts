import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

// Sair de todos os grupos não tem um contrato financeiro atômico aprovado.
function unavailable() {
  return NextResponse.json(
    { ok: false, error: 'A saída de todos os grupos está temporariamente indisponível.' },
    { status: 501, headers: { 'Cache-Control': 'private, no-store' } },
  );
}

export const GET = unavailable;
export const POST = unavailable;
export const PUT = unavailable;
export const PATCH = unavailable;
export const DELETE = unavailable;
