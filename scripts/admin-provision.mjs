// Node 24. O operador confere UUID e e-mail em fonte independente.
// Nunca executar com dados enviados pelo cliente ou pelo navegador.
export async function provision(env, args) {
  const { NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key,
    DIVVY_ADMIN_ID: id, DIVVY_ADMIN_EMAIL: email } = env;
  if (args.length > 1 || (args.length && args[0] !== '--apply')) {
    throw new Error('argumento inválido');
  }
  if (!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url) || !key ||
      !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id) || !email?.trim()) {
    throw new Error('configuração inválida');
  }
  const path = '/auth/v1/admin/users/' + id;
  async function request(endpoint, method = 'GET') {
    const res = await fetch(url + endpoint, {
      method, redirect: 'error', signal: AbortSignal.timeout(10000),
      headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: method === 'PUT' ? JSON.stringify({ app_metadata: { divvy_role: 'super_admin' } }) : undefined,
    });
    if (!res.ok) throw new Error('serviço indisponível');
    return res.json();
  }
  async function check() {
    const user = await request(path);
    if (user.id !== id || user.email !== email || !user.email_confirmed_at ||
        !user.factors?.some(f => f.factor_type === 'totp' && f.status === 'verified')) {
      throw new Error('identidade ou segundo fator inválido');
    }
    const rows = await request('/rest/v1/userprofiles?select=id,status,is_super_admin&id=eq.' + id);
    if (rows.length !== 1 || rows[0].id !== id || rows[0].status !== 'active' || rows[0].is_super_admin !== true) {
      throw new Error('perfil não autorizado');
    }
    return user.app_metadata?.divvy_role;
  }
  const role = await check();
  if (role === 'super_admin') return 'Papel já configurado. Nenhuma alteração.';
  if (role != null) throw new Error('papel existente incompatível');
  if (!args.length) return 'Prévia concluída. Perfil elegível, sem alterações.';
  await request(path, 'PUT');
  if (await check() !== 'super_admin') throw new Error('alteração não confirmada');
  return 'Papel confirmado. Renove a sessão e valide o segundo fator.';
}

if (import.meta.main) {
  try {
    console.log(await provision(process.env, process.argv.slice(2)));
  } catch {
    console.error('Provisionamento não confirmado. Confira configuração, identidade, MFA e estado atual antes de repetir.');
    process.exitCode = 1;
  }
}
