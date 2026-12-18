import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { provision } from '../scripts/admin-provision.mjs';

const env = {
  NEXT_PUBLIC_SUPABASE_URL: 'https://ficticio.supabase.co',
  SUPABASE_SERVICE_ROLE_KEY: 'ficticia',
  DIVVY_ADMIN_ID: '00000000-0000-4000-8000-000000000001',
  DIVVY_ADMIN_EMAIL: 'admin@example.invalid',
};
const id = env.DIVVY_ADMIN_ID;
const identity = { id, email: env.DIVVY_ADMIN_EMAIL, email_confirmed_at: '2026-01-01',
  factors: [{ factor_type: 'totp', status: 'verified' }] };
const profile = { id, status: 'active', is_super_admin: true };
function simulate(t, { user = {}, rows = [profile], status = 200, persisted = true } = {}) {
  const writes = [];
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.equal(init.redirect, 'error');
    assert.equal(init.headers.apikey, env.SUPABASE_SERVICE_ROLE_KEY);
    assert.equal(init.headers.Authorization, 'Bearer ' + env.SUPABASE_SERVICE_ROLE_KEY);
    if (url.includes('/rest/v1/')) {
      assert.ok(url.endsWith('id=eq.' + id));
      return Response.json(rows);
    }
    assert.equal(url, env.NEXT_PUBLIC_SUPABASE_URL + '/auth/v1/admin/users/' + id);
    if (init.method === 'PUT') writes.push(JSON.parse(init.body));
    const meta = writes.length && persisted ? writes[0] : {};
    return Response.json({ ...identity, ...user, ...meta }, { status });
  });
  return writes;
}
test('Prévia não altera dados. Aplicação valida identidade e é idempotente', async t => {
  const writes = simulate(t);
  assert.match(await provision(env, []), /Prévia/);
  assert.equal(writes.length, 0);
  assert.match(await provision(env, ['--apply']), /Papel confirmado/);
  assert.match(await provision(env, ['--apply']), /já configurado/);
  assert.deepEqual(writes, [{ app_metadata: { divvy_role: 'super_admin' } }]);
});
test('Impede configuração insegura e argumentos inesperados', async t => {
  const calls = t.mock.method(globalThis, 'fetch', assert.fail);
  for (const key in env) await assert.rejects(provision({ ...env, [key]: '' }, []), /configuração/);
  await assert.rejects(provision({ ...env, DIVVY_ADMIN_EMAIL: undefined }, []), /configuração/);
  for (const args of [['--apply', '--force'], ['--force']]) await assert.rejects(provision(env, args), /argumento/);
  assert.equal(calls.mock.callCount(), 0);
});
for (const [name, options] of Object.entries({
  identidade: { user: { id: 'outro' } }, email: { user: { email: 'outro' } },
  pendente: { user: { email_confirmed_at: null } }, semFator: { user: { factors: undefined } },
  fatorIncorreto: { user: { factors: [{ factor_type: 'phone', status: 'verified' }] } },
  naoVerificado: { user: { factors: [{ factor_type: 'totp', status: 'unverified' }] } },
  ausente: { rows: [] }, perfilErrado: { rows: [{ ...profile, id: 'outro' }] },
  suspenso: { rows: [{ ...profile, status: 'suspended' }] },
  semPapel: { rows: [{ ...profile, is_super_admin: false }] },
  conflito: { user: { app_metadata: { divvy_role: 'suporte' } } }, falha: { status: 503 },
})) {
  test('Não concede acesso em caso de ' + name, async t => {
    const writes = simulate(t, options);
    await assert.rejects(provision(env, ['--apply']));
    assert.equal(writes.length, 0);
  });
}
test('Confere a persistência depois da escrita', async t => {
  const writes = simulate(t, { persisted: false });
  await assert.rejects(provision(env, ['--apply']), /não confirmada/);
  assert.equal(writes.length, 1);
});
test('CLI falha sem configuração e não expõe segredos', () => {
  const result = spawnSync(process.execPath, ['scripts/admin-provision.mjs'], {
    env: { NODE_V8_COVERAGE: process.env.NODE_V8_COVERAGE ?? '', SUPABASE_SERVICE_ROLE_KEY: 'secreto' },
    encoding: 'utf8',
  });
  assert.equal(result.status, 1);
  assert.doesNotMatch(result.stderr, /secreto/);
});
test('CLI em prévia usa apenas GET e não divulga identidade ou chave', () => {
  const mock = `globalThis.fetch = async (url, init) => {
    if (init.method !== 'GET') throw new Error('escrita inesperada');
    return Response.json(url.includes('/rest/v1/') ? [${JSON.stringify(profile)}] : ${JSON.stringify(identity)});
  };`;
  const result = spawnSync(process.execPath, ['--import', 'data:text/javascript,' + encodeURIComponent(mock), 'scripts/admin-provision.mjs'], {
    env: { ...env, NODE_V8_COVERAGE: process.env.NODE_V8_COVERAGE ?? '' }, encoding: 'utf8',
  });
  assert.equal(result.status, 0);
  assert.match(result.stdout, /Prévia/);
  for (const value of Object.values(env)) assert.ok(!result.stdout.includes(value));
});
