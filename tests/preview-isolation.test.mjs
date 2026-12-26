import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {assertPreviewIsolation} from '../lib/previewEnvironment.mjs';
import {passwordResetRedirect} from '../lib/passwordResetRedirect.ts';

const database='https://abcdefghijklmnopqrst.supabase.co';
const preview='https://divvy-homologacao-fixture.vercel.app';
const key='synthetic-anon-fixture';
const valid={
  VERCEL_ENV:'preview',VERCEL_URL:'deploy-fixture.vercel.app',
  VERCEL_BRANCH_URL:'divvy-homologacao-fixture.vercel.app',
  DIVVY_PREVIEW_ISOLATED:'1',DIVVY_PREVIEW_SUPABASE_URL:database,
  NEXT_PUBLIC_SUPABASE_URL:database,NEXT_PUBLIC_SUPABASE_ANON_KEY:key,DIVVY_PREVIEW_SUPABASE_ANON_KEY:key,
  NEXT_PUBLIC_APP_URL:preview,NEXT_PUBLIC_SITE_URL:preview,
};
test('somente a branch temporária de homologação deixa de disparar deploy Git automático',()=>{
  const config=JSON.parse(readFileSync(new URL('../vercel.json',import.meta.url),'utf8'));
  assert.equal(config.framework,'nextjs');
  assert.deepEqual(config.git.deploymentEnabled,{'atualizacao/2026-12-25-homologacao-financeira':false});
});
test('produção e CI local mantêm configuração anterior, mesmo sem opt-in',()=>{
  assert.equal(assertPreviewIsolation({}),false);
  assert.equal(assertPreviewIsolation({VERCEL_ENV:'development'}),false);
  assert.equal(assertPreviewIsolation({VERCEL_ENV:'production',NEXT_PUBLIC_SUPABASE_URL:'https://jpgifiumxqzbroejhudc.supabase.co',RESEND_API_KEY:'fixture'}),false);
});
test('preview isolada precisa de opt-in, backend e endereço exatos; guard não recebe valores nos erros',()=>{
  assert.equal(assertPreviewIsolation(valid),true);
  assert.equal(assertPreviewIsolation({...valid,SUPABASE_URL:database,SUPABASE_ANON_KEY:key}),true);
  for (const patch of [
    {DIVVY_PREVIEW_ISOLATED:undefined},{DIVVY_PREVIEW_ISOLATED:'true'},{NEXT_PUBLIC_SUPABASE_URL:undefined},
    {NEXT_PUBLIC_SUPABASE_URL:'https://jpgifiumxqzbroejhudc.supabase.co',DIVVY_PREVIEW_SUPABASE_URL:'https://jpgifiumxqzbroejhudc.supabase.co'},
    {NEXT_PUBLIC_SUPABASE_URL:database+'/rest/v1'},{NEXT_PUBLIC_SUPABASE_URL:database+'@example.invalid'},
    {NEXT_PUBLIC_SUPABASE_URL:database+'.invalid'},{DIVVY_PREVIEW_SUPABASE_URL:'https://another.invalid'},
    {SUPABASE_URL:'https://jpgifiumxqzbroejhudc.supabase.co'},
    {NEXT_PUBLIC_SUPABASE_ANON_KEY:undefined},{NEXT_PUBLIC_SUPABASE_ANON_KEY:'different-fixture'},
    {SUPABASE_ANON_KEY:'different-fixture'},{DIVVY_PREVIEW_SUPABASE_ANON_KEY:undefined},
    {NEXT_PUBLIC_APP_URL:'https://divvyapp.online'},{NEXT_PUBLIC_SITE_URL:'https://divvyapp.online'},
    {NEXT_PUBLIC_APP_URL:'https://another-fixture.vercel.app',NEXT_PUBLIC_SITE_URL:'https://another-fixture.vercel.app'},
    {NEXT_PUBLIC_SITE_URL:preview+'/path'},{NEXT_PUBLIC_SITEURL:'https://divvyapp.online'},
    {VERCEL_URL:undefined,VERCEL_BRANCH_URL:undefined},
    {MAILJET_API_KEY:'private-fixture'},{MAILJET_SECRET_KEY:'private-fixture'},
    {RESEND_API_KEY:'private-fixture'},{NEXT_PUBLIC_RESEND_API_KEY:'private-fixture'},
    {SUPABASE_SERVICE_ROLE_KEY:'private-fixture'},{SUPABASE_SERVICE_ROLE_KEY:'one-fixture',DIVVY_PREVIEW_SERVICE_ROLE_KEY:'other-fixture'},
  ]) {
    assert.throws(()=>assertPreviewIsolation({...valid,...patch}),error=> {
      assert.equal(error.message,'Homologação bloqueada: confirme o ambiente isolado de teste antes de criar a prévia.');
      assert.doesNotMatch(error.message,/fixture|supabase\.co|private/); return true;
    });
  }
  const service='synthetic-service-fixture';
  assert.equal(assertPreviewIsolation({...valid,SUPABASE_SERVICE_ROLE_KEY:service,DIVVY_PREVIEW_SERVICE_ROLE_KEY:service}),true);
});
test('next.config executa o guard antes de construir a configuração e deriva flags públicas da preview validada',()=>{
  const config=readFileSync(new URL('../next.config.mjs',import.meta.url),'utf8');
  assert.match(config,/const isolatedPreview = assertPreviewIsolation\(process\.env\)/);
  assert.match(config,/NEXT_PUBLIC_DIVVY_PREVIEW_ACTIVE: isolatedPreview \? '1' : '0'/);
  assert.match(config,/NEXT_PUBLIC_DIVVY_PREVIEW_RESET_ENABLED: isolatedPreview && process\.env\.NEXT_PUBLIC_DIVVY_PREVIEW_RESET_ENABLED === '1'/);
});
test('recuperação em homologação só usa a origem preview exata autorizada, nunca produção como fallback',()=>{
  const production='https://divvyapp.online/auth/update-password';
  assert.equal(passwordResetRedirect(false,false,'https://divvyapp.online'),production);
  assert.equal(passwordResetRedirect(false,true,preview,preview),production);
  assert.equal(passwordResetRedirect(true,true,preview,preview),preview+'/auth/update-password');
  for (const [enabled,origin,configured] of [
    [false,preview,preview],[true,preview,undefined],[true,'https://divvyapp.online','https://divvyapp.online'],
    [true,'https://another-fixture.vercel.app',preview],
    [true,'https://fixture.vercel.app.invalid','https://fixture.vercel.app.invalid'],
    [true,preview+'/path',preview+'/path'],
  ]) assert.equal(passwordResetRedirect(true,enabled,origin,configured),null);
});
