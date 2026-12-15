import assert from 'node:assert/strict';
import test from 'node:test';
import { loadCategoryRows, requestCategoryApi } from '../lib/categoryRequests.ts';

const api=url=>url;
const mock=(data,status=200)=>async()=>Response.json(data,{status});
test('somente uma lista válida pode ser interpretada como vazia',async()=>{
  assert.deepEqual(await loadCategoryRows(api('/stub'),undefined,mock({ok:true,categories:[]})),[]);
  await assert.rejects(loadCategoryRows('/stub',undefined,mock({ok:true})),/incompleta/);
  await assert.rejects(loadCategoryRows('/stub',undefined,mock({ok:false,categories:[],error:'proibido'})),/proibido/);
});
test('erro do servidor, rede e corpo não JSON não contam como sucesso',async()=>{
  await assert.rejects(requestCategoryApi('/stub',undefined,mock({ok:true},500)),/concluir/);
  await assert.rejects(requestCategoryApi('/stub',undefined,async()=>new Response('html')),/concluir/);
  await assert.rejects(requestCategoryApi('/stub',undefined,async()=>{throw new Error('offline');}),/Sem conexão/);
});
