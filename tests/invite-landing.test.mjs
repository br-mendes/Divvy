import assert from 'node:assert/strict';
import test from 'node:test';
import {readInviteLanding,acceptedInviteGroup} from '../lib/inviteLanding.ts';
const group='00000000-0000-0000-0000-000000000001',token='00000000-0000-0000-0000-000000000110';
const body={ok:true,invite:{valid:true,token,divvy:{id:group,name:' Viagem '}}};

test('consulta só exibe grupo e nome de convite válido vinculado ao token',()=>{
  assert.deepEqual(readInviteLanding(body,token),{name:'Viagem',group});
  for(const invite of [{...body.invite,valid:false},{...body.invite,token:group},...[' ',null,{}].map(name=>({...body.invite,divvy:{id:group,name}})),{...body.invite,divvy:{id:'outro',name:'Viagem'}}]) {
    assert.equal(readInviteLanding({...body,invite},token),null);
  }
  assert.equal(readInviteLanding(body,token+'\n'),null);
});
test('aceite só abre grupo revisado e vinculado ao token',()=>{
  assert.equal(acceptedInviteGroup({ok:true,token,divvyId:group},token,group),group);
  for(const divvyId of ['undefined','/dashboard',group+'\n',null,token]) assert.equal(acceptedInviteGroup({ok:true,token,divvyId},token,group),null);
  assert.equal(acceptedInviteGroup({ok:false,token,divvyId:group},token,group),null);
  assert.equal(acceptedInviteGroup({ok:true,token:group,divvyId:group},token,group),null);
});
