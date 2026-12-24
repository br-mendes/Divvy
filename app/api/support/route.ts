// Public support is currently handled by the FAQ and the email draft page.
// A configured service key must never turn an unimplemented endpoint into a receipt.
function unavailable() {
  return Response.json(
    { ok: false, code: 'SUPPORT_NOT_IMPLEMENTED', error: 'O formulário de suporte está indisponível. Consulte a página de suporte.' },
    { status: 501, headers: { 'Cache-Control': 'no-store' } }
  );
}

export { unavailable as GET, unavailable as POST, unavailable as PUT, unavailable as PATCH, unavailable as DELETE };
