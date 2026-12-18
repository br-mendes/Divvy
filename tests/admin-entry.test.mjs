import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

// Execute the actual middleware, replacing only Next and Supabase transports.
const modules = {
  '@supabase/ssr': `export function createServerClient(url, key, { cookies }) {
    return { from(){return this},select(){return this},or(){return this},maybeSingle(){return {data:null,error:{code:'42P01'}}},auth: { getUser() {
      const signedIn = cookies.getAll().length > 0;
      cookies.setAll([{name:'session',value:'refreshed',options:{}}]);
      return {data:{user: signedIn ? {id:'fixture'} : null}};
    }}};
  }`,
  'next/server': `function response(location) {
    const list = [];
    return {location, cookies:{getAll:()=>list,set:(cookie,value)=>list.push(value ? {name:cookie,value} : cookie)}};
  }
  export const NextResponse = {next:()=>response(null),redirect:response};`,
};
const hooks = registerHooks({resolve(name,context,next) {
  if (Object.hasOwn(modules,name)) return {shortCircuit:true,url:'data:text/javascript,'+encodeURIComponent(modules[name])};
  return next(name,context);
}});
const {middleware} = await import('../middleware.ts');
hooks.deregister();

async function visit(path, signedIn = true) {
  const nextUrl = new URL(path, 'https://divvy.invalid');
  const cookies = {getAll:()=>signedIn ? [{name:'session',value:'fixture'}] : [],set:()=>{}};
  const result = await middleware({url:nextUrl.href,nextUrl,cookies});
  assert.equal(result.cookies.getAll()[0].value,'refreshed');
  return result.location;
}

test('Login de administrador retorna à tela que consulta a autorização no servidor', async () => {
  const login = await visit('/admin',false);
  assert.equal(login.pathname,'/auth/login');
  assert.equal(login.searchParams.get('redirect'),'/admin');
  const dest = await visit(login.href);
  assert.equal(dest.href,'https://divvy.invalid/admin');
  assert.equal(await visit(dest.href),null);
});

test('A sessão chega à etapa de MFA sem consultar a tabela administrativa antiga', async () => {
  assert.equal(await visit('/admin'),null);
  assert.equal(await visit('/admin/'),null);
  assert.equal((await visit('/auth/login?next=%2Fadmin')).pathname,'/admin');
});

test('Não redireciona para destinos externos nem altera o destino padrão', async () => {
  for (const path of ['/auth/login','/auth/signup','/auth/login?redirect=//outside.invalid','/auth/login?redirect=/adminx']) {
    assert.equal((await visit(path)).href,'https://divvy.invalid/groups');
  }
  assert.equal(await visit('/auth/login',false),null);
  assert.equal(await visit('/join',false),null);
  assert.equal((await visit('/groups?a=1',false)).searchParams.get('redirect'),'/groups?a=1');
});
