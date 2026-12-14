import test from 'node:test';
import assert from 'node:assert/strict';
import { applyConfirmedPayments } from '../lib/confirmedPayments.ts';
import { suggestSettlement } from '../lib/settlement.ts';

const debt=[{userId:'a',balanceCents:-1001},{userId:'b',balanceCents:1001},{userId:'c',balanceCents:0}];
const paid=(from,to,amount)=>({from_user_id:from,to_user_id:to,amount_cents:amount});
test('acerto confirmado reduz os dois lados do saldo em centavos e a proposta não cobra o mesmo valor',()=>{
 const rows=applyConfirmedPayments(debt,[paid('a','b',401),paid('a','b',100)]);
 assert.deepEqual(rows,[{userId:'a',balanceCents:-500,adjustmentCents:501},{userId:'b',balanceCents:500,adjustmentCents:-501},{userId:'c',balanceCents:0,adjustmentCents:0}]);
 assert.deepEqual(suggestSettlement(rows),[{fromUserId:'a',toUserId:'b',amountCents:500}]);
 assert.deepEqual(suggestSettlement(applyConfirmedPayments(debt,[paid('a','b',1001)])),[]);
});
test('não esconde acerto inválido, pertencente a ex-integrante ou com valor fora da precisão',()=>{
 for(const x of [paid('a','x',100),paid('a','a',100),paid('a','b',0),paid('a','b',12.1),paid('a','b',Number.MAX_SAFE_INTEGER+1)])
  assert.equal(applyConfirmedPayments(debt,[x]),null);
 assert.equal(applyConfirmedPayments(debt,[paid('a','b',Number.MAX_SAFE_INTEGER),paid('a','b',1)]),null);
});
