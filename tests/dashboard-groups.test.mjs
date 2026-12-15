import assert from 'node:assert/strict';
import test from 'node:test';
import { readDashboardGroups } from '../lib/dashboardGroups.ts';

test('dashboard shows empty only when the API confirms a valid empty list', async () => {
  assert.deepEqual(await readDashboardGroups(Response.json({ok:true,groups:[]})), {kind:'success',groups:[]});
  const groups = [{id:'fixture',name:'Viagem',type:null}];
  assert.deepEqual(await readDashboardGroups(Response.json({ok:true,groups})), {kind:'success',groups});
  for (const payload of [{}, {ok:false,groups:[]}, {ok:true,groups:null}, {ok:true,groups:[null]}]) {
    assert.deepEqual(await readDashboardGroups(Response.json(payload)), {kind:'unavailable'});
  }
  assert.deepEqual(await readDashboardGroups(new Response('Página HTML')), {kind:'unavailable'});
});

test('dashboard prompts login only on HTTP 401', async () => {
  assert.deepEqual(await readDashboardGroups(new Response(null,{status:401})), {kind:'unauthenticated'});
  assert.deepEqual(await readDashboardGroups(new Response(null,{status:500})), {kind:'unavailable'});
});
