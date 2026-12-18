import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';


const methods = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];
for (const route of ['groups', 'users', 'users/[id]/status', 'tickets/[id]']) {
  const handlers = await import('../app/api/admin/' + route + '/route.ts');
  for (const method of methods) {
    test(method + ' /api/admin/' + route + ' informa indisponibilidade', async t => {
      const external = t.mock.method(globalThis, 'fetch', () => assert.fail('Consulta externa inesperada'));
      const url = 'https://divvy.invalid/api/admin/' + route.replace('[id]', '123');
      for (let attempt = 0; attempt < 2; attempt++) {
        const response = await handlers[method](new Request(url, { method }));
        assert.equal(response.status, 501);
        assert.equal(response.headers.get('cache-control'), 'no-store');
        assert.deepEqual(await response.json(), {
          ok: false,
          code: 'ADMIN_NOT_IMPLEMENTED',
          error: 'Operação administrativa indisponível.',
        });
      }
      assert.equal(external.mock.callCount(), 0);
    });
  }
}

test('Estatísticas expõe apenas GET entre os cinco métodos avaliados', async () => {
  const stats = await import('../app/api/admin/stats/route.ts');
  assert.deepEqual(methods.filter(method => method in stats), ['GET']);
});

test('Painel evita exceções por identidade e resolução fictícia', () => {
  const page = readFileSync('app/admin/page.tsx', 'utf8');
  assert.doesNotMatch(page, /user\.email\s*===|handleResolveTicket/);
  assert.match(readFileSync('app/api/admin/stats/route.ts', 'utf8'), /is_super_admin/);
  assert.match(page, /access\?\.token !== token/);
  assert.match(page, /<AdminMfa onVerified=\{recheck\}/);
  assert.match(page, /role="alert"/);
});

test('Painel protege as três listas de respostas antigas e anuncia a seção selecionada', () => {
  const page = readFileSync('app/admin/page.tsx', 'utf8');
  for (const setter of ['setUsersList', 'setGroupsList', 'setTickets']) {
    assert.ok(page.includes('if (current === request.current) ' + setter + '('), setter);
  }
  assert.ok(page.includes('aria-pressed={activeTab === tab.id}'));
  assert.ok(page.includes('Nenhum chamado encontrado.'));
});
