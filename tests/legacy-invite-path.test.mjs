import assert from 'node:assert/strict';
import test from 'node:test';
import {legacyInvitePath,inviteSignupCallback} from '../lib/legacyInvitePath.ts';
test('link antigo válido preserva o token e abre a página atual de convite',()=>{
 const token='12345678-AbCd-1234-1234-123456789abc';
 assert.equal(legacyInvitePath(token),'/invite/'+token);
 for(const value of [token+'\n','/groups','//public.test','abc#def',token+'%20','']) assert.equal(legacyInvitePath(value),null);
});

test('email confirmation redirects only to valid internal invitation, preserving no external URL',()=>{
 const token='12345678-AbCd-1234-1234-123456789abc';
 const origin='https://divvy.invalid';
 const callback=new URL(inviteSignupCallback('/invite/'+token,origin));
 assert.equal(callback.origin,origin);
 assert.equal(callback.pathname,'/auth/callback');
 assert.equal(callback.searchParams.get('next'),'/invite/'+token);
 for(const v of [undefined,null,'/groups','//outside.test/invite/'+token,'https://outside.test/invite/'+token,'/invite/'+token+'?x=1','/invite/'+token+'#x','/invite/'+token+'\n','/invite/invalid']) assert.equal(inviteSignupCallback(v,origin),undefined);
});
