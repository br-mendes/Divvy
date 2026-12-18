import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

for (const route of ['groups', 'users', 'users/[id]/status', 'tickets/[id]']) {
  test('admin does not simulate success: ' + route, async () => {
    const source = readFileSync('app/api/admin/' + route + '/route.ts', 'utf8');
    const handlers = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));
    for (const method of ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']) {
      const response = await handlers[method](new Request('https://example.invalid/', { method }));
      assert.equal(response.status, 501);
      assert.equal(response.headers.get('cache-control'), 'no-store');
      const body = await response.json();
      assert.equal(body.ok, false);
      assert.equal(body.code, 'ADMIN_NOT_IMPLEMENTED');
    }
  });
}

test('admin page avoids identity exceptions and fake ticket resolution', () => {
  const page = readFileSync('app/admin/page.tsx', 'utf8');
  assert.doesNotMatch(page, /user\.email\s*===|handleResolveTicket/);
  assert.match(readFileSync('app/api/admin/stats/route.ts', 'utf8'), /is_super_admin/);
  assert.match(page, /access\?\.token !== token/);
  assert.match(page, /<AdminMfa onVerified=\{recheck\}/);
  assert.match(page, /role="alert"/);
});
