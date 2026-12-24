// Exercise the production build with no real database or credentials.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';

const port = 38191;
const base = `http://127.0.0.1:${port}`;
const server = spawn(process.execPath, [
  'node_modules/next/dist/bin/next', 'start', '--hostname', '127.0.0.1', '--port', String(port),
], {
  stdio: ['ignore', 'inherit', 'inherit'],
  env: {
    ...process.env,
    NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54321',
    NEXT_PUBLIC_SUPABASE_ANON_KEY: 'local-build-only',
    NEXT_PUBLIC_APP_URL: base,
  },
});
const stopped = new Promise((resolve) => server.once('exit', resolve));
const request = (path) => fetch(base + path, { redirect: 'manual', signal: AbortSignal.timeout(5000) });

try {
  let ready = false;
  for (let attempt = 0; attempt < 100 && server.exitCode === null; attempt++) {
    const response = await request('/auth/login').catch(() => null);
    if (response) {
      assert.equal(response.status, 200, 'Login must render');
      const html = await response.text();
      const stylePaths = [...new Set([...html.matchAll(/href="(\/_next\/static\/[^"]+\.css)"/g)]
        .map(match => match[1]))];
      assert(stylePaths.length > 0, 'Login must link to compiled styles');
      const styles = await Promise.all(stylePaths.map(async path => {
        const stylesheet = await request(path);
        assert.equal(stylesheet.status, 200, 'Compiled styles must load');
        assert.match(stylesheet.headers.get('content-type') ?? '', /text\/css/i);
        return stylesheet.text();
      }));
      assert(styles.some(css => css.includes('.flex') && css.includes('.min-h-screen')),
        'Tailwind utilities must survive compilation');
      ready = true;
      break;
    }
    await delay(100);
  }
  assert(ready, 'The built server did not start');

  for (const path of ['/groups', '/dashboard?tab=balances', '/group?from=bookmark', '/dashboard/divvies', '/dashboard/new?source=favorite', '/dashboard/create-divvy', '/dashboard/expenses', '/dashboard/balances', '/dashboard/divvies/local-test?tab=balances', '/divvy/local-test?tab=members', '/groups/local-test', '/admin']) {
    const response = await request(path);
    assert.equal(response.status, 307);
    const target = new URL(response.headers.get('location'), base);
    assert.equal(target.pathname, '/auth/login');
    assert.equal(target.searchParams.get('redirect'), path);
    await response.text();
  }

  const legacyLogin = await request('/login?redirect=%2Fdashboard%3Ftab%3Dbalances');
  assert.equal(legacyLogin.status, 307);
  const legacyTarget = new URL(legacyLogin.headers.get('location'), base);
  assert.equal(legacyTarget.pathname, '/auth/login');
  assert.equal(legacyTarget.searchParams.get('redirect'), '/dashboard?tab=balances');
  await legacyLogin.text();

  for (const path of ['/api/groups', '/api/groups/local-test/expenses', '/api/groups/local-test/balances']) {
    const response = await request(path);
    assert.equal(response.status, 401, `${path} must reject anonymous access`);
    const result = await response.json();
    assert.equal(result.ok, false);
    if (!path.endsWith('/balances')) assert.equal(result.code, 'UNAUTHENTICATED');
  }

  const reorderUrl = '/api/groups/12345678-1234-1234-1234-123456789abc/categories/reorder';
  const reorder = await fetch(base + reorderUrl, { method: 'POST', signal: AbortSignal.timeout(5000) });
  assert.equal(reorder.status, 401, 'Category reorder must not run without a session');
  assert.equal((await reorder.json()).ok, false);

  const exportUrl = '/api/groups/12345678-1234-1234-1234-123456789abc/expenses/export.csv';
  const csv = await request(exportUrl);
  assert.equal(csv.status, 401);
  assert.match(csv.headers.get('cache-control') ?? '', /private, no-store/);
  assert.equal(csv.headers.has('content-disposition'), false);
  assert.equal((await csv.json()).ok, false);
  const nonGet = await fetch(base + exportUrl, {method:'POST'});
  assert.equal(nonGet.status, 405);
  await nonGet.text();

  const recurring = await request('/api/groups/12345678-1234-1234-1234-123456789abc/expenses/recurring');
  assert.equal(recurring.status, process.env.DIVVY_RECURRING_ENABLED === '1' ? 401 : 404);
  assert.equal((await recurring.json()).ok, false);

  const payments = await request('/api/groups/12345678-1234-1234-1234-123456789abc/settlements/payments');
  assert.equal(payments.status, process.env.DIVVY_SETTLEMENT_LEDGER_ENABLED === '1' ? 401 : 404);
  assert.equal((await payments.json()).ok, false);

  for (const action of ['create-pending', 'mark-sent', 'confirm', 'reject']) {
    const response = await fetch(base + '/api/payments/' + action, {
      method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(5000),
    });
    assert.equal(response.status, 404, 'Legacy payment writes must stay retired: ' + action);
    await response.text();
  }

  for (const method of ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']) {
    const legacyExpenses = await fetch(base + '/api/expenses', { method, redirect: 'manual', signal: AbortSignal.timeout(5000) });
    assert.equal(legacyExpenses.status, 404, 'Retired legacy expenses must not return a false success');
    await legacyExpenses.text();
  }

  const oldTestPage = await request('/test-email');
  assert.equal(oldTestPage.status, 404, 'The public email test page was retired');
  await oldTestPage.text();
  for (const method of ['GET', 'POST']) {
    const legacyEmail = await fetch(base + '/api/send-email', { method });
    assert.equal(legacyEmail.status, 404, 'The legacy route must not claim to send email');
    await legacyEmail.text();
  }

  for (const [method, path] of [
    ['GET', '/api/admin/broadcasts/list'],
    ['POST', '/api/admin/broadcast'],
    ['DELETE', '/api/admin/broadcasts/removed'],
  ]) {
    const response = await fetch(base + path, { method, redirect: 'manual' });
    assert.equal(response.status, 404, 'Retired broadcast routes must not claim success');
    await response.text();
  }

  const adminStats = await request('/api/admin/stats');
  assert.equal(adminStats.status, 401);
  assert.match(adminStats.headers.get('cache-control') ?? '', /no-store/);
  assert.equal(typeof (await adminStats.json()).error, 'string');

  for (const method of ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']) {
    for (const path of ['groups', 'users', 'users/123/status', 'tickets/123', 'stats']) {
      if (path === 'stats' && method === 'GET') continue; // Verified above with the anonymous session.
      const url = '/api/admin/' + path;
      const response = await fetch(base + url, { method, redirect: 'manual', signal: AbortSignal.timeout(5000) });
      assert.equal(response.status, path === 'stats' ? 405 : 501, method + ' ' + url);
      if (path === 'stats') {
        await response.text();
        continue;
      }
      assert.match(response.headers.get('cache-control') ?? '', /no-store/);
      assert.deepEqual(await response.json(), {
        ok: false, code: 'ADMIN_NOT_IMPLEMENTED', error: 'Operação administrativa indisponível.',
      });
    }
  }

  // The public support page offers FAQ/email drafts rather than a form that sends.
  const support = await request('/support');
  assert.equal(support.status, 200);
  const supportHtml = await support.text();
  assert.match(supportHtml, /O formulário de suporte está indisponível/);
  const mailtoLinks = [...supportHtml.matchAll(/href="(mailto:[^"]+)"/g)].map(match => match[1]);
  assert.equal(mailtoLinks.length, 4, 'support contact and three draft links');
  for (const link of mailtoLinks) assert.equal(new URL(link).pathname, 'suporte@divvyapp.online');
  assert.doesNotMatch(supportHtml, /@divvy\.app\b/i);
  const terms = await request('/terms');
  assert.equal(terms.status, 200);
  const termsHtml = await terms.text();
  assert.match(termsHtml, /href="mailto:suporte@divvyapp\.online"/);
  assert.doesNotMatch(termsHtml, /@divvy\.app\b/i);
  const privacy = await request('/privacy');
  assert.equal(privacy.status, 200);
  assert.doesNotMatch(await privacy.text(), /@divvy\.app\b/i);
  for (const method of ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']) {
    const response = await fetch(base + '/api/support', { method, redirect: 'manual', signal: AbortSignal.timeout(5000) });
    assert.equal(response.status, 501, method + ' /api/support');
    assert.match(response.headers.get('cache-control') ?? '', /no-store/);
    assert.deepEqual(await response.json(), {
      ok: false, code: 'SUPPORT_NOT_IMPLEMENTED', error: 'O formulário de suporte está indisponível. Consulte a página de suporte.',
    });
  }

  const session = await request('/api/auth/session');
  assert.equal(session.status, 200);
  assert.match(session.headers.get('cache-control') ?? '', /no-store/);
  assert.deepEqual(await session.json(), { ok: true, authenticated: false });
  console.log('HTTP smoke: login, redirects, session and anonymous data isolation passed');
} finally {
  server.kill();
  await stopped;
}
