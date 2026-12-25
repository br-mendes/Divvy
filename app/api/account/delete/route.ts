import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

// A exclusão global de identidade e dados não tem contrato aprovado.
// Nunca afirmar que a conta foi excluída sem executar essa operação.
function unavailable() {
  return NextResponse.json(
    { ok: false, error: 'A exclusão de conta por aqui está indisponível. Para exercer seus direitos, contate contato@divvyapp.online.' },
    { status: 501, headers: { 'Cache-Control': 'private, no-store' } },
  );
}
export const GET = unavailable;
export const POST = unavailable;
export const PUT = unavailable;
export const PATCH = unavailable;
export const DELETE = unavailable;
