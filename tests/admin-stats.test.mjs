import test from 'node:test';
import assert from 'node:assert/strict';
import { GET } from '../app/api/admin/stats/route.ts';

const id = 'b639ede1-192d-4594-8051-d020518da825';
const identity = {
  id, email_confirmed_at: '2026-01-01T00:00:00Z',
  app_metadata: { divvy_role: 'super_admin' },
};
const admin = { is_super_admin: true, status: 'active' };
const config = {
  NEXT_PUBLIC_SUPABASE_URL: 'https://supabase.invalid',
  NEXT_PUBLIC_SUPABASE_ANON_KEY: 'chave-publica-ficticia',
  SUPABASE_SERVICE_ROLE_KEY: 'chave-privada-ficticia',
};
const encode = data => Buffer.from(JSON.stringify(data)).toString('base64url');
function bearer(claims = {}) {
  return 'Bearer ' + encode({ alg: 'HS256', typ: 'JWT' }) + '.' +
    encode({ sub: id, aal: 'aal2', app_metadata: identity.app_metadata, ...claims }) + '.c2ln';
}

// Apenas a fronteira do Supabase é simulada. Nenhuma chamada sai do processo.
async function executar(t, options = {}) {
  const original = {};
  for (const [key, value] of Object.entries(config)) {
    original[key] = process.env[key];
    if (options.omitir === key) delete process.env[key];
    else process.env[key] = value;
  }
  t.after(() => {
    for (const [key, value] of Object.entries(original)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  const chamadas = [];
  const { authorization = bearer(), user = identity, profiles = [admin] } = options;
  t.mock.method(globalThis, 'fetch', async (input, init) => {
    const req = new Request(input, init);
    const url = new URL(req.url);
    chamadas.push({ req, url });
    if (options.falha === chamadas.length) throw new Error('Falha de rede');
    if (url.pathname === '/auth/v1/user') {
      return Response.json(user, { status: options.authStatus ?? 200 });
    }
    if (req.method === 'GET' && url.pathname === '/rest/v1/userprofiles') {
      return Response.json(profiles, { status: options.profileStatus ?? 200 });
    }
    if (req.method !== 'HEAD') throw new Error('Método inesperado');
    const total = url.pathname.endsWith('/userprofiles') ? 12 :
      url.searchParams.has('isarchived') && url.searchParams.has('endedat') ? 3 : 7;
    const headers = options.range === null ? {} :
      { 'content-range': options.range ?? '*/' + total };
    return new Response(null, { status: options.countStatus ?? 200, headers });
  });
  const headers = authorization ? { authorization } : {};
  const response = await GET(new Request('https://divvy.invalid/api/admin/stats', { headers }));
  const body = await response.json();
  assert.equal(response.status, options.status);
  assert.match(response.headers.get('cache-control') ?? '', /no-store/);
  assert.ok(!JSON.stringify(body).includes(config.SUPABASE_SERVICE_ROLE_KEY));
  for (const { url } of chamadas) assert.equal(url.origin, config.NEXT_PUBLIC_SUPABASE_URL);
  if (options.status === 401 || options.status === 403) {
    assert.ok(!chamadas.some(({ req }) => req.method === 'HEAD'));
  }
  return { chamadas, body };
}

test('Administrador com segundo fator recebe somente os três totais reais', async t => {
  const { chamadas, body } = await executar(t, { status: 200 });
  assert.deepEqual(body, { totalUsers: 12, totalDivvies: 7, activeGroups: 3 });
  assert.equal(chamadas.length, 5);
  const [auth, profile, ...counts] = chamadas;
  assert.equal(auth.url.pathname, '/auth/v1/user');
  assert.equal(auth.req.headers.get('authorization'), bearer());
  assert.equal(auth.req.headers.get('apikey'), config.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  assert.equal(profile.url.searchParams.get('id'), 'eq.' + id);
  assert.equal(profile.url.searchParams.get('select'), 'is_super_admin,status');
  assert.deepEqual(counts.map(c => c.url.pathname).sort(),
    ['/rest/v1/divvies', '/rest/v1/divvies', '/rest/v1/userprofiles']);
  const active = counts.find(({ url }) => url.searchParams.has('isarchived'));
  assert.equal(active.url.searchParams.get('isarchived'), 'not.is.true');
  assert.equal(active.url.searchParams.get('endedat'), 'is.null');
  for (const { req } of counts) {
    assert.equal(req.method, 'HEAD');
    assert.match(req.headers.get('prefer') ?? '', /count=exact/);
  }
});

test('Aceita contagem exata com intervalo de registros', async t => {
  const { body } = await executar(t, { range: '0-8/9', status: 200 });
  assert.deepEqual(body, { totalUsers: 9, totalDivvies: 9, activeGroups: 9 });
});

test('Exibe zero somente quando o serviço confirma a contagem', async t => {
  const { body } = await executar(t, { range: '*/0', status: 200 });
  assert.deepEqual(body, { totalUsers: 0, totalDivvies: 0, activeGroups: 0 });
});

for (const [caso, authorization] of [
  ['ausente', null], ['com esquema diferente', 'Basic abc'], ['malformada', 'Bearer sem-pontos'],
]) {
  test('Rejeita credencial ' + caso + ' sem consulta externa', async t => {
    const { chamadas } = await executar(t, { authorization, status: 401 });
    assert.equal(chamadas.length, 0);
  });
}
for (const omitir of Object.keys(config)) {
  test('Não consulta serviços sem ' + omitir, async t => {
    const { chamadas } = await executar(t, { omitir, status: 503 });
    assert.equal(chamadas.length, 0);
  });
}
for (const authStatus of [401, 403, 429, 500]) {
  test('Trata resposta ' + authStatus + ' do serviço de autenticação', async t => {
    const { chamadas } = await executar(t, { authStatus, status: [401, 403].includes(authStatus) ? 401 : 503 });
    assert.equal(chamadas.length, 1);
  });
}
for (const [caso, options] of [
  ['com identidade divergente', { authorization: bearer({ sub: 'outra-conta' }) }],
  ['sem segundo fator', { authorization: bearer({ aal: 'aal1' }) }],
  ['sem e-mail confirmado', { user: { ...identity, email_confirmed_at: null } }],
  ['sem identificação', { user: { ...identity, id: undefined } }],
  ['sem função administrativa', { user: { ...identity, app_metadata: undefined } }],
  ['com permissão apenas no perfil editável', { user: { ...identity, app_metadata: {}, user_metadata: identity.app_metadata } }],
  ['sem perfil local', { profiles: [] }],
  ['com perfil duplicado', { profiles: [admin, admin] }],
  ['com perfil suspenso', { profiles: [{ ...admin, status: 'suspended' }] }],
  ['com perfil sem privilégio', { profiles: [{ ...admin, is_super_admin: false }] }],
]) {
  test('Nega acesso ' + caso, async t => {
    await executar(t, { ...options, status: 403 });
  });
}
for (const [caso, options] of [
  ['consulta ao perfil indisponível', { profileStatus: 500 }],
  ['contagem indisponível', { countStatus: 503 }],
  ['total ausente', { range: null }],
  ['total desconhecido', { range: '*/*' }],
  ['total inválido', { range: '*/xyz' }],
  ['total fora da precisão inteira', { range: '*/9007199254740992' }],
  ['falha na autenticação', { falha: 1 }],
  ['falha no perfil', { falha: 2 }],
  ['falha na contagem', { falha: 3 }],
]) {
  test('Não inventa totais em caso de ' + caso, async t => {
    const { body } = await executar(t, { ...options, status: 503 });
    assert.equal(body.totalUsers, undefined);
  });
}

test('Cadastro de MFA antecede a concessão, sem expor contagens', async t => {
  const { body } = await executar(t, { authorization: bearer({ aal: 'aal1' }),
    user: { ...identity, app_metadata: {} }, status: 403 });
  assert.deepEqual(Object.keys(body).sort(), ['code', 'error']);
  assert.equal(body.code, 'MFA_REQUIRED');
});

test('MFA sozinho não concede privilégios', async t => {
  const { body } = await executar(t, { user: { ...identity, app_metadata: {} }, status: 403 });
  assert.equal(body.code, 'ROLE_REQUIRED');
});

test('Perfil suspenso não entra no fluxo de cadastro de MFA', async t => {
  const { body } = await executar(t, { profiles: [{ ...admin, status: 'suspended' }],
    authorization: bearer({ aal: 'aal1' }), status: 403 });
  assert.equal(body.code, undefined);
});
