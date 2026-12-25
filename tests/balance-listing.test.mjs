import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
const hooks=registerHooks({resolve(s,c,n){return s==='./divvyPaymentReviewView'?n(s+'.ts',c):n(s,c);}});
const {readBalanceListing}=await import('../lib/balanceListing.ts');
hooks.deregister();

const from={user_id:'a',full_name:'Pessoa A',email:'',role:'member',total_paid:0,total_owes:0,net_balance:-12.01,confirmed_adjustment:-12.01};
const to={...from,user_id:'b',full_name:'Pessoa B',net_balance:12.01,confirmed_adjustment:12.01};
const transfer={fromUserId:'a',toUserId:'b',amountCents:1201};
const payload={ok:true,divvyId:'group',total_expenses:0,member_balances:[from,to],
  settlement:{basis:'confirmed_payments',currency:'BRL',pendingCount:2,transfers:[transfer]}};

test('reads server totals and cents, including zero expenses with confirmed adjustments',()=>{
  const read=readBalanceListing(payload,'group');
  assert.equal(read.totalExpenses,0);
  assert.deepEqual(read.members,[from,to]);
  assert.deepEqual(read.settlement.transfers,[transfer]);
  assert.equal(read.settlement.basis,'confirmed_payments');
});

test('rejects an incomplete, mismatched, or misleading balance listing',()=>{
  for(const bad of [
    {...payload,total_expenses:undefined}, {...payload,divvyId:'other'}, {...payload,ok:false},
    {...payload,member_balances:[from,{...to,net_balance:null}]},
    {...payload,member_balances:[from,{...to,user_id:'a'}]}, {...payload,settlement:null},
    {...payload,settlement:{...payload.settlement,basis:'unknown'}},
    {...payload,settlement:{...payload.settlement,transfers:[{...transfer,amountCents:12.01}]}},
    {...payload,settlement:{...payload.settlement,transfers:[{...transfer,toUserId:'absent'}]}},
    {...payload,settlement:{...payload.settlement,transfers:[transfer,{...transfer,amountCents:1202}]}},
  ]) assert.equal(readBalanceListing(bad,'group'),null);
});

test('historic balances accept former identities only as non-authorizing read rows',()=>{
  const former={...to,role:undefined,email:'',former:true,full_name:'Ex-integrante (b)'};
  const historic={...payload,member_balances:[from,former],settlement:{
    ...payload.settlement,basis:'expenses_only',pendingCount:0,historicalOnly:true,
  }};
  const read=readBalanceListing(historic,'group');
  assert.equal(read.settlement.historicalOnly,true);
  assert.equal(read.members[1].former,true);
  assert.equal(readBalanceListing({...historic,settlement:{...historic.settlement,historicalOnly:undefined}},'group'),null);
  assert.equal(readBalanceListing({...historic,member_balances:[from,{...former,role:'owner'}]},'group'),null);
  assert.equal(readBalanceListing({...historic,member_balances:[from,{...former,email:'private@example.test'}]},'group'),null);
  assert.equal(readBalanceListing({...payload,settlement:{...payload.settlement,historicalOnly:true}},'group'),null);
});
