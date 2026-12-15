import assert from 'node:assert/strict';
import test from 'node:test';
import {legacyInvitePath} from '../lib/legacyInvitePath.ts';
test('link antigo válido preserva o token e abre a página atual de convite',()=>{
 const token='12345678-AbCd-1234-1234-123456789abc';
 assert.equal(legacyInvitePath(token),'/invite/'+token);
 for(const value of [token+'\n','/groups','//public.test','abc#def',token+'%20','']) assert.equal(legacyInvitePath(value),null);
});
