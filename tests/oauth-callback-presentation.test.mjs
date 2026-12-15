import assert from 'node:assert/strict';
import test from 'node:test';
import {registerHooks} from 'node:module';
const hook=registerHooks({resolve(s,c,n){return s.startsWith('./')&&!s.endsWith('.ts')?n(s+'.ts',c):n(s,c);}});
const {callbackPresentation,callbackFailures,confirmsCallbackSession}=await import('../lib/oauthCallbackPresentation.ts');
hook.deregister();

test('maps provider refusal without echoing descriptions or credentials',()=>{
  const page=callbackPresentation('?error=access_denied&error_description=private&next=%2Fgroups','#access_token=private');
  assert.equal(page.failure,'cancelled');
  assert.equal(page.login,'/auth/login?redirect=%2Fgroups');
  assert.equal(callbackPresentation('','#error_code=other&error_description=private').failure,'provider');
  assert.doesNotMatch(JSON.stringify({page,callbackFailures}),/private|access_token/);
});
test('retry link keeps an internal destination without using provider parameters',()=>{
  assert.deepEqual(callbackPresentation('?next=%2Fgroups%3Ftab%3Dpayments&code=temporary',''),{
    failure:null,next:'/groups?tab=payments',login:'/auth/login?redirect=%2Fgroups%3Ftab%3Dpayments',
  });
  assert.equal(callbackPresentation('?redirect=https%3A%2F%2Fexample.test','').next,'/dashboard');
});
test('only navigates after the server confirms an authenticated cookie session',()=>{
  assert.equal(confirmsCallbackSession(true,{ok:true,authenticated:true}),true);
  for(const x of [null,{ok:true},{ok:true,authenticated:false},{ok:false,authenticated:true}])
    assert.equal(confirmsCallbackSession(true,x),false);
  assert.equal(confirmsCallbackSession(false,{ok:true,authenticated:true}),false);
});

test('Google sign-in uses the internal callback without requesting provider offline access',async()=>{
  const {readFileSync}=await import('node:fs');
  const file=readFileSync(new URL('../hooks/useAuth.tsx',import.meta.url),'utf8');
  const google=file.slice(file.indexOf('const signInWithGoogle ='),file.indexOf('return (\n    <AuthContext.Provider'));
  assert.match(google,/sanitizeNextPath[\s\S]*auth\/callback[\s\S]*provider: 'google'[\s\S]*options: \{ redirectTo \}/);
  assert.doesNotMatch(google,/access_type|prompt:\s*['"]consent/);
});
