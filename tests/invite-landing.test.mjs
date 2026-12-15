import assert from 'node:assert/strict';
import test from 'node:test';
import {inviteLandingName,acceptedInviteGroup} from '../lib/inviteLanding.ts';

test('consulta só exibe o nome de um convite válido e completo',()=>{
  assert.equal(inviteLandingName({ok:true,invite:{valid:true,divvy:{name:' Viagem '}}}),'Viagem');
  assert.equal(inviteLandingName({ok:true,invite:{valid:false,divvy:{name:'Grupo'}}}),null);
  for(const name of [null,{},' '])assert.equal(inviteLandingName({ok:true,invite:{valid:true,divvy:{name}}}),null);
});
test('aceite só permite abrir um grupo identificado na resposta confirmada',()=>{
  const id='00000000-0000-0000-0000-000000000001';
  assert.equal(acceptedInviteGroup({ok:true,divvyId:id}),id);
  for(const divvyId of ['undefined','/dashboard',id+'\n',null])assert.equal(acceptedInviteGroup({ok:true,divvyId}),null);
  assert.equal(acceptedInviteGroup({ok:false,divvyId:id}),null);
});
