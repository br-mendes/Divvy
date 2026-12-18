// No business operation is available until server authorization and persistence are implemented.
function unavailable() {
  return Response.json(
    { ok: false, code: 'ADMIN_NOT_IMPLEMENTED', error: 'Operação administrativa indisponível.' },
    { status: 501, headers: { 'Cache-Control': 'no-store' } }
  );
}

export { unavailable as GET, unavailable as POST, unavailable as PUT, unavailable as PATCH, unavailable as DELETE };
