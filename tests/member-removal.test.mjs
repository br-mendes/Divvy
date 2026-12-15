import assert from 'node:assert/strict';
import test from 'node:test';
import { readMemberRemoval, verifyMemberGone } from '../lib/memberRemoval.ts';

test('uma resposta genérica não confirma remoção ou criação de pedido', async () => {
  assert.equal(await readMemberRemoval(Response.json({ok:true,action:'removed'})), 'removed');
  assert.equal(await readMemberRemoval(Response.json({ok:true,action:'requested',request:{id:'pedido'}})), 'requested');
  for (const data of [{ok:false,action:'removed'}, {ok:true}, {ok:true,action:'requested'}, null]) {
    assert.equal(await readMemberRemoval(Response.json(data)), null);
  }
  assert.equal(await readMemberRemoval(new Response('broken')), null);
});
test('só confirma remoção ao reler o grupo correto e não encontrar mais o membro', async () => {
  const result = (members, id = 'group') => Response.json({ok:true,group:{id},userId:'other',members});
  assert.equal(await verifyMemberGone(result([{userid:'other'}]),'group','target'), true);
  assert.equal(await verifyMemberGone(result([{userid:'TARGET'}]),'group','target'), false);
  assert.equal(await verifyMemberGone(result([],'other'),'group','target'), false);
  assert.equal(await verifyMemberGone(result([]),'group','target'), false);
  assert.equal(await verifyMemberGone(result([null]),'group','target'), false);
});
