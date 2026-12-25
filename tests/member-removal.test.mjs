import assert from 'node:assert/strict';
import test from 'node:test';
import { readMemberRemoval, readVerifiedMemberIds, verifyMemberGone } from '../lib/memberRemoval.ts';

test('uma resposta genérica não confirma remoção ou criação de pedido', async () => {
  const read = response=>readMemberRemoval(response,'group','actor','target');
  const receipt={id:'00000000-0000-0000-0000-000000000010',divvyid:'group',requested_by:'actor',target_userid:'target',
    receipt_verified:true,type:'remove_member',status:'pending'};
  assert.equal(await read(Response.json({ok:true,action:'removed'})), 'removed');
  assert.equal(await read(Response.json({ok:true,action:'requested',request:receipt})), 'requested');
  for (const data of [{ok:false,action:'removed'}, {ok:true}, {ok:true,action:'requested'}, null,
    ...Object.entries({id:'bad',divvyid:'foreign',requested_by:'foreign',target_userid:'foreign',
      type:'other',status:'rejected',receipt_verified:false}).map(([key,value])=>(
      {ok:true,action:'requested',request:{...receipt,[key]:value}}))]) {
    assert.equal(await read(Response.json(data)), null);
  }
  assert.equal(await read(new Response('broken')), null);
  assert.equal(await read(Response.json({ok:true,action:'requested',request:receipt},{status:409})), null);
});
test('só confirma remoção ao reler o grupo correto e não encontrar mais o membro', async () => {
  const result = (members, id = 'group') => Response.json({ok:true,group:{id},userId:'other',members});
  assert.equal(await verifyMemberGone(result([{userid:'other'}]),'group','target'), true);
  assert.equal(await verifyMemberGone(result([{userid:'TARGET'}]),'group','target'), false);
  assert.equal(await verifyMemberGone(result([],'other'),'group','target'), false);
  assert.equal(await verifyMemberGone(result([]),'group','target'), false);
  assert.equal(await verifyMemberGone(result([null]),'group','target'), false);
});

test('a conferência de integrantes não transforma falhas e escopos inválidos em lista vazia',async()=>{
  const valid={ok:true,group:{id:'group'},userId:'actor',members:[{userid:'actor'}]};
  for(const bad of [null,{...valid,ok:false},{...valid,group:null},{...valid,group:{id:123}},
    {...valid,userId:null},{...valid,userId:' '},{...valid,members:null},{...valid,members:[{userid:' '}]}]) {
    assert.equal(await readVerifiedMemberIds(Response.json(bad),'group'),null);
  }
  assert.equal(await readVerifiedMemberIds(new Response('broken'),'group'),null);
  assert.equal(await readVerifiedMemberIds(Response.json(valid,{status:503}),'group'),null);
});
