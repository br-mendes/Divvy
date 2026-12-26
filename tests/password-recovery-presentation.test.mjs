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

test('only acknowledged password saves receive a success step; recovery uses the fixed production destination', () => {
  const update = readFileSync(new URL('../app/auth/update-password/page.tsx',import.meta.url),'utf8');
  const help = readFileSync(new URL('../app/auth/reset/page.tsx',import.meta.url),'utf8');
  assert.match(update,/if \(!data\.user\)[^\n]+[\s\S]*setPassword\(''\);[\s\S]*setConfirmation\(''\);[\s\S]*setGate\('saved'\)/);
  assert.match(update,/gate === 'saved'[\s\S]*Senha atualizada/);
  assert.doesNotMatch(update,/router\.(replace|push)|error\.message/);
  assert.match(help,/onSubmit=\{submit\}/);
  assert.ok(help.includes('supabase.auth.resetPasswordForEmail(email,'));
  assert.match(help,/passwordResetRedirect\([\s\S]*if \(!redirectTo\) \{ setState\('unavailable'\); return; \}[\s\S]*resetPasswordForEmail\(email, \{ redirectTo \}\)/);
  assert.match(help,/Se houver uma conta elegível/);
  assert.doesNotMatch(help,/error\.message|SERVICE_ROLE|RESEND_API_KEY/);
});

test('only authorized invitations reach the provider and acceptance requires an id', () => {
  const api = readFileSync(new URL('../app/api/invite/send/route.ts',import.meta.url),'utf8');
  assert.match(api,/db\.rpc\('divvy_issue_invite_receipt'[\s\S]*!uuid\(data\.token\)[\s\S]*data\.divvyId !== group[\s\S]*data\.email !== email[\s\S]*fetch\('https:\/\/api\.mailjet\.com/);
  assert.ok(api.includes("Email: 'noreply@divvyapp.online'"));
  assert.ok(api.includes('https://divvyapp.online/invite/'));
  assert.match(api,/emailAccepted = message\?\.Status === 'success'[\s\S]*recipient\.Email\.toLowerCase\(\) === email[\s\S]*recipient\.MessageUUID/);
});
