const headers = { 'Cache-Control': 'private, no-store' };

function failure(status: number, error: string) {
  return Response.json({ error }, { status, headers });
}

export async function GET(request: Request) {
  const token = /^Bearer ([\w-]+\.[\w-]+\.[\w-]+)$/i.exec(request.headers.get('authorization') ?? '')?.[1];
  if (!token) return failure(401, 'Entre novamente para continuar.');

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const unavailable = () => failure(503, 'Não foi possível consultar as estatísticas. Tente novamente.');
  const denied = () => failure(403, 'Confirme o acesso administrativo e o segundo fator.');
  if (!url || !anon || !key) return unavailable();

  try {
    const auth = await fetch(url + '/auth/v1/user', {
      headers: { apikey: anon, Authorization: 'Bearer ' + token },
      cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(8000),
    });
    if (auth.status === 401 || auth.status === 403) return failure(401, 'Sessão inválida. Entre novamente.');
    if (!auth.ok) return unavailable();
    const user = await auth.json();
    // Supabase Auth validated this exact token. Never trust editable user_metadata.
    const claims = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString());
    if (!user.id || claims.sub !== user.id || !user.email_confirmed_at) {
      return denied();
    }

    const read = (path: string, method: 'GET' | 'HEAD') =>
      fetch(url + '/rest/v1/' + path, {
        method, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(8000),
        headers: { apikey: key, Authorization: 'Bearer ' + key, Prefer: 'count=exact' },
      });
    const profile = await read('userprofiles?select=is_super_admin,status&id=eq.' + encodeURIComponent(user.id), 'GET');
    if (!profile.ok) return unavailable();
    const rows = await profile.json();
    if (rows.length !== 1 || rows[0].is_super_admin !== true || rows[0].status !== 'active') return denied();

    // Enrollment and provisioning are separate. Neither state may read totals.
    if (claims.aal !== 'aal2') {
      return Response.json({ code: 'MFA_REQUIRED', error: 'Confirme o segundo fator.' }, { status: 403, headers });
    }
    if (user.app_metadata?.divvy_role !== 'super_admin') {
      return Response.json({ code: 'ROLE_REQUIRED', error: 'Acesso administrativo pendente.' }, { status: 403, headers });
    }

    async function count(path: string) {
      const response = await read(path, 'HEAD');
      const value = /^(?:\*|\d+-\d+)\/(\d+)$/.exec(response.headers.get('content-range') ?? '');
      if (!response.ok || !value || !Number.isSafeInteger(Number(value[1]))) throw new Error('Contagem indisponível');
      return Number(value[1]);
    }
    const [totalUsers, totalDivvies, activeGroups] = await Promise.all([
      count('userprofiles?select=id'),
      count('divvies?select=id'),
      count('divvies?select=id&isarchived=not.is.true&endedat=is.null'),
    ]);
    return Response.json({ totalUsers, totalDivvies, activeGroups }, { headers });
  } catch {
    return unavailable();
  }
}
