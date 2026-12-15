import assert from 'node:assert/strict';
import test from 'node:test';
import { inviteReceipt } from '../lib/inviteReceipt.ts';

const path = '/invite/00000000-0000-0000-0000-000000000001';
test('reconhece somente um link de convite confirmado do próprio Divvy', () => {
  assert.deepEqual(inviteReceipt(200, {ok:true,inviteLink:path}), {kind:'confirmed',path});
  for (const inviteLink of [null, 'https://outside.test'+path, '//outside.test'+path, path+'?extra', '/join/a', path+'/', path+'\n']) {
    assert.deepEqual(inviteReceipt(200, {ok:true,inviteLink}), {kind:'uncertain'});
  }
});
test('separa rejeição explícita de resposta que não confirma a criação', () => {
  for (const status of [400,401,403]) assert.equal(inviteReceipt(status, {ok:false}).kind, 'rejected');
  for (const [status, body] of [[200,{inviteLink:path}],[200,null],[503,{ok:false}],[401,null]]) {
    assert.deepEqual(inviteReceipt(status,body), {kind:'uncertain'});
  }
});
