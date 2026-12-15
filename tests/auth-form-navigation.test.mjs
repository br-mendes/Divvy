import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';

const hook = registerHooks({
  resolve(specifier, context, next) {
    return specifier.endsWith('/lib/getURL')
      ? next(specifier + '.ts', context) : next(specifier, context);
  },
});
const { authSwitchHref, readAuthDestination } = await import('../app/auth/login/destination.ts');
hook.deregister();

test('auth switch keeps safe in-app targets across normal links', () => {
  const value = '/groups/example?tab=members&mode=view#list';
  const params = new URLSearchParams({ next: value });
  assert.equal(readAuthDestination(params), value);
  for (const path of ['/auth/signup', '/auth/login']) {
    const link = new URL(authSwitchHref(path, value), 'https://divvy.invalid');
    assert.equal(link.pathname, path);
    assert.equal(link.searchParams.get('redirect'), value);
    assert.equal(authSwitchHref(path, null), path);
  }
});

test('auth links never preserve an external URL or bypass redirect precedence', () => {
  assert.equal(readAuthDestination(new URLSearchParams({redirect: '//outside.test', next: '/groups'})), '/dashboard');
  assert.equal(readAuthDestination(new URLSearchParams({redirect: 'https://outside.test/groups'})), '/dashboard');
  assert.equal(authSwitchHref('/auth/login','/\\outside.test'),'/auth/login?redirect=%2Fdashboard');
  assert.equal(readAuthDestination(new URLSearchParams()), null);
});

test('both forms listen for restored pages and announce progress and alert state', () => {
  for (const method of ['login', 'signup']) {
    const source = readFileSync(new URL('../app/auth/' + method + '/page.tsx', import.meta.url), 'utf8');
    assert.match(source, /window\.addEventListener\('pageshow', recover\)/);
    assert.match(source, /if \(!event\.persisted \|\| \w+\.current !== 'google'\) return;/);
    assert.match(source, /window\.removeEventListener\('pageshow', recover\)/);
    assert.match(source, /role="status" className="sr-only"/);
    assert.match(source, /tabIndex=\{-1\} role="alert"/);
  }
});
