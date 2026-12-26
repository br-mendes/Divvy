import assert from 'node:assert/strict';
import test from 'node:test';
import { inviteReceipt } from '../lib/inviteReceipt.ts';

const path = '/invite/00000000-0000-0000-0000-000000000001';
const group='00000000-0000-0000-0000-000000000010',email='invite@example.invalid';
const valid={ok:true,divvyId:group,email,emailAccepted:false,inviteLink:path};
const read=(status,body)=>inviteReceipt(status,body,group,email);
test('reconhece somente um link confirmado para o grupo e o destinatário revisados', () => {
  assert.deepEqual(read(200,valid),{kind:'confirmed',path,emailAccepted:false});
  assert.deepEqual(read(200,{...valid,emailAccepted:true}),{kind:'confirmed',path,emailAccepted:true});
  for (const inviteLink of [null, 'https://outside.test'+path, '//outside.test'+path, path+'?extra', '/join/a', path+'/', path+'\n']) {
    assert.deepEqual(read(200,{...valid,inviteLink}),{kind:'uncertain'});
  }
  for(const body of [{...valid,divvyId:'different'},{...valid,email:'other@example.invalid'},{...valid,emailAccepted:undefined},{...valid,emailAccepted:'true'}])
    assert.deepEqual(read(200,body),{kind:'uncertain'});
  assert.deepEqual(read(206,valid),{kind:'uncertain'});
});
test('separa rejeição explícita de resposta que não confirma a criação', () => {
  for (const status of [400,401,403,409]) assert.equal(read(status,{ok:false}).kind,'rejected');
  for (const [status, body] of [[200,{inviteLink:path}],[200,null],[503,{ok:false}],[401,null]]) assert.deepEqual(read(status,body),{kind:'uncertain'});
});
