import { registerHooks } from 'node:module';
import assert from 'node:assert/strict';
import test from 'node:test';

const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (specifier === 'server-only') return next('data:text/javascript,export {}', context);
    if (specifier === '@/lib/email/resend') {
      return next(new URL('../lib/email/resend.ts', import.meta.url).href, context);
    }
    return next(specifier, context);
  },
});
const { sendRemovalRequestEmail } = await import('../lib/email/requests.ts');
hooks.deregister();

const request = {
  to: ['member-a@example.test', ' member-a@example.test ', 'member-b@example.test'],
  groupName: 'Grupo fictício',
  groupId: 'group-test',
  requesterEmail: 'requester@example.test',
  targetEmail: 'target@example.test',
};

function fixture(t, responder) {
  const originalFetch = globalThis.fetch;
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push({ url: String(url), payload: JSON.parse(options.body) });
    return responder();
  });
  const keys = ['RESEND_API_KEY', 'RESEND_FROM', 'NEXT_PUBLIC_APP_URL'];
  const previous = keys.map(key => process.env[key]);
  [process.env.RESEND_API_KEY, process.env.RESEND_FROM, process.env.NEXT_PUBLIC_APP_URL] =
    ['synthetic-test-only', 'Divvy <mailer@example.test>', 'https://divvy.example.test/'];
  t.after(() => {
    globalThis.fetch = originalFetch;
    keys.forEach((key, i) => {
      if (previous[i] === undefined) delete process.env[key];
      else process.env[key] = previous[i];
    });
  });
  return calls;
}

test('uses the Resend SDK, deduplicates and sends privately to each expected recipient', async t => {
  const calls = fixture(t, () => Response.json({ id: 'synthetic-id' }));
  await sendRemovalRequestEmail(request);
  assert.equal(calls.length, 2);
  assert.deepEqual(calls.map(call => [call.payload.to].flat()), [
    ['member-a@example.test'], ['member-b@example.test'],
  ]);
  for (const { url, payload } of calls) {
    assert.equal(new URL(url).pathname, '/emails');
    assert.equal(payload.from, 'Divvy <mailer@example.test>');
    assert.match(payload.subject, /Grupo fictício/);
    assert.match(payload.text, /https:\/\/divvy\.example\.test\/groups\/group-test\?tab=requests/);
  }
});

test('provider 429 or a success response without receipt is not a successful send', async t => {
  let status = 429;
  const calls = fixture(t, () => status === 429
    ? Response.json({ name: 'rate_limit_exceeded', message: 'private@example.test' }, { status })
    : Response.json({}));
  for (const value of [429, 200]) {
    status = value;
    await assert.rejects(sendRemovalRequestEmail(request), { message: 'Não foi possível confirmar o envio do e-mail.' });
  }
  assert.equal(calls.length, 2);
});

test('network errors do not expose provider details or silently succeed', async t => {
  const calls = fixture(t, () => { throw new Error('private@example.test'); });
  await assert.rejects(sendRemovalRequestEmail(request), { message: 'Não foi possível confirmar o envio do e-mail.' });
  assert.equal(calls.length, 1);
});

test('no provider calls with missing config or no recipient', async t => {
  const calls = fixture(t, () => { assert.fail('no network requests expected'); });
  await assert.rejects(sendRemovalRequestEmail({ ...request, to: [' '] }), /Nenhum destinatário/);
  delete process.env.RESEND_API_KEY;
  await assert.rejects(sendRemovalRequestEmail(request), /não configurado/);
  assert.equal(calls.length, 0);
});
