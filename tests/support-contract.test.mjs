import assert from 'node:assert/strict';
import test from 'node:test';
import * as route from '../app/api/support/route.ts';

test('unimplemented support never reports delivery, with or without a configured service key', async t => {
  const old = process.env.SUPABASE_SERVICE_ROLE_KEY;
  t.after(() => {
    if (old === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = old;
  });
  t.mock.method(globalThis, 'fetch', () => assert.fail('No service should be called'));
  for (const key of [undefined, 'synthetic-only']) {
    if (key === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = key;
    for (const method of ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']) {
      const response = await route[method](new Request('http://localhost/api/support', { method }));
      assert.equal(response.status, 501);
      assert.equal(response.headers.get('cache-control'), 'no-store');
      assert.deepEqual(await response.json(), {
        ok: false, code: 'SUPPORT_NOT_IMPLEMENTED', error: 'O formulário de suporte está indisponível. Consulte a página de suporte.',
      });
    }
  }
});
