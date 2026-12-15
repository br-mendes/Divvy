import assert from 'node:assert/strict';
import test from 'node:test';
import { registerHooks } from 'node:module';
const hook=registerHooks({resolve(s,c,n){return s.startsWith('./')&&!s.endsWith('.ts')?n(s+'.ts',c):n(s,c);}});
const {groupClosureDetails,groupClosureReadFailure}=await import('../lib/groupClosure.ts');
hook.deregister();

const id='group-a';
const member=(user_id,full_name,net_balance)=>({user_id,full_name,email:'',total_paid:0,total_owes:0,net_balance,confirmed_adjustment:0});
const fixture=(member_balances,pendingCount=0)=>({
  ok:true,divvyId:id,member_balances,total_expenses:3,
  settlement:{basis:'confirmed_payments',currency:'BRL',pendingCount,transfers:[]},
});

test('permissions and expired sessions are distinct from an unavailable closure reading',()=>{
  assert.deepEqual([401,403,404,422,503].map(groupClosureReadFailure),['session','forbidden','error','error','error']);
});

test('review lists largest open values first, preserving order for ties and the exact signed cents',()=>{
  const details=groupClosureDetails(fixture([
    member('small','Clara',-0.01),member('payer','Bia',-12.35),member('zero','Caio',0),
    member('receiver','Ana',12.35),member('other','Daniel',0.01),
  ],2),id);
  assert.deepEqual(details.outstanding.map(({id,cents})=>[id,cents]),[
    ['payer',-1235],['receiver',1235],['small',-1],['other',1],
  ]);
  assert.equal(details.openCount,4);
  assert.equal(details.pendingCount,2);
  assert.equal(details.ready,false);
});

test('one remaining reason blocks closure even when the other check passes',()=>{
  assert.equal(groupClosureDetails(fixture([member('zero','Caio',0)],1),id).ready,false);
  assert.equal(groupClosureDetails(fixture([member('not-zero','Caio',-0.01)]),id).ready,false);
  assert.equal(groupClosureDetails(fixture([member('zero','Caio',0)]),id).ready,true);
  assert.equal(groupClosureDetails(fixture([member('not-exact','Caio',0.001)]),id),null);
});
