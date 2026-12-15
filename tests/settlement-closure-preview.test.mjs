import assert from 'node:assert/strict';
import test from 'node:test';
import {registerHooks} from 'node:module';
const hook=registerHooks({resolve(s,c,n){return s.startsWith('./')&&!s.endsWith('.ts')?n(s+'.ts',c):n(s,c);}});
const {settlementClosurePreview,archiveFailure,groupClosureDetails}=await import('../lib/groupClosure.ts');
hook.deregister();

const make=(balances,pendingCount=0,basis='confirmed_payments')=>({
  ok:true,divvyId:'g',total_expenses:2,settlement:{pendingCount,basis,currency:'BRL',transfers:[]},
  member_balances:balances.map((net_balance,i)=>({user_id:String(i+1),full_name:'Pessoa '+i,email:'',net_balance,total_paid:0,total_owes:0,confirmed_adjustment:0})),
});
test('zero open balance is required for every member, not the sum of the group',()=>{
  assert.deepEqual(settlementClosurePreview(make([-100,60,40]),'g'),{openCount:3,pendingCount:0,ready:false});
  assert.deepEqual(settlementClosurePreview(make([-40,0,40]),'g'),{openCount:2,pendingCount:0,ready:false});
  assert.deepEqual(settlementClosurePreview(make([0,0,0]),'g'),{openCount:0,pendingCount:0,ready:true});
});
test('pending payments prevent closing even after zero; absent and unrelated data fail closed',()=>{
  assert.deepEqual(settlementClosurePreview(make([0,0,0],1),'g'),{openCount:0,pendingCount:1,ready:false});
  assert.equal(settlementClosurePreview(make([]),'g'),null);
  assert.equal(settlementClosurePreview(make([0,0],0,'expenses_only'),'g'),null);
  assert.equal(settlementClosurePreview(make([0,0]),'other'),null);
  for(const reason of ['PDS01','PDS02','PDS03'])assert.equal(archiveFailure(reason).status,409);
});

test('closure details show only outstanding people, preserving direction and exact cents',()=>{
  const result=groupClosureDetails(make([-37.29,0,37.29],1),'g');
  assert.deepEqual(result.outstanding.map(({id,cents})=>({id,cents})),[
    {id:'1',cents:-3729},{id:'3',cents:3729},
  ]);
  assert.equal(result.ready,false);
  assert.equal(groupClosureDetails(make([-0.004,0.004]),'g'),null);
});
