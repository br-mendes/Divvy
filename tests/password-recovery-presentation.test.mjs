import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';

import {passwordIssue,recoveryUpdateIssue} from '../app/auth/update-password/recoveryPresentation.ts';

test('validates private input locally, without trimming actual password bytes', () => {
  assert.equal(passwordIssue('   ', '   '), 'missing');
  assert.equal(passwordIssue('abc ', 'abc'), 'mismatch');
  assert.equal(passwordIssue('abc ', 'abc '), null);
  assert.equal(passwordIssue('abc', ''), 'mismatch');
});

test('classifies documented known codes but never echoes provider messages', () => {
  const cases = [
    ['session_not_found','session'], ['refresh_token_not_found','session'],
    ['reauthentication_needed','session'], ['weak_password','weak'],
    ['same_password','same'], ['over_request_rate_limit','limit'],
    ['https://example.invalid/private-link','unknown'],
  ];
  for (const [code,presentation] of cases) {
    assert.equal(recoveryUpdateIssue({code,message:'provider credentials'}),presentation);
  }
  assert.equal(recoveryUpdateIssue({name:'AuthSessionMissingError'}),'session');
  assert.equal(recoveryUpdateIssue(null),'unknown');
  assert.equal(recoveryUpdateIssue(new Error('transient error')),'unknown');
});

test('only acknowledged password saves receive a success step; help sends no link', () => {
  const update = readFileSync(new URL('../app/auth/update-password/page.tsx',import.meta.url),'utf8');
  const help = readFileSync(new URL('../app/auth/reset/page.tsx',import.meta.url),'utf8');
  assert.match(update,/if \(!data\.user\)[^\n]+[\s\S]*setPassword\(''\);[\s\S]*setConfirmation\(''\);[\s\S]*setGate\('saved'\)/);
  assert.match(update,/gate === 'saved'[\s\S]*Senha atualizada/);
  assert.doesNotMatch(update,/router\.(replace|push)|error\.message/);
  assert.match(help,/não solicita nem envia links de recuperação/);
  assert.match(help,/href="\/support"/);
  assert.doesNotMatch(help,/resetPasswordForEmail|onSubmit/);
});
