import assert from 'node:assert/strict';
import test from 'node:test';
import { financialMemberIds,isHistoricalSettlement } from '../lib/financialMemberHistory.ts';
import { expenseBalancesCents } from '../lib/splits.ts';
import { applyConfirmedPayments } from '../lib/confirmedPayments.ts';
import { suggestSettlement } from '../lib/settlement.ts';

const expenses = [{id:'1',paidbyuserid:'former',amount:20.01,currency:'BRL'}];
const splits = [
  {expenseid:'1',participantuserid:'former',amountowed:10},
  {expenseid:'1',participantuserid:'current',amountowed:10.01},
];
const confirmed = [{from_user_id:'current',to_user_id:'former',amount_cents:1001}];

test('historical union keeps recorded expense, split and settled payment totals unchanged', () => {
  const before = expenseBalancesCents(['current','former'],expenses,splits);
  const identities = financialMemberIds(['current'],['former']);
  assert.deepEqual(identities,['current','former']);
  const after = expenseBalancesCents(identities,expenses,splits);
  assert.deepEqual(after,before);
  assert.deepEqual(applyConfirmedPayments(after,confirmed).map(x=>x.balanceCents),[0,0]);
  assert.deepEqual(suggestSettlement(applyConfirmedPayments(after,confirmed)),[]);
  const dated = suggestSettlement(after);
  assert.deepEqual(dated,[{fromUserId:'current',toUserId:'former',amountCents:1001}]);
  assert.equal(isHistoricalSettlement(dated,new Set(['current'])),true);
  assert.equal(isHistoricalSettlement([],new Set(['current'])),false);
  assert.equal(isHistoricalSettlement(dated,new Set(['current','former'])),false);
});

test('rejoining the same identity is counted once, and unknown or malformed ledgers fail closed', () => {
  assert.deepEqual(financialMemberIds(['current','former'],['former']),['current','former']);
  assert.equal(financialMemberIds(['current','current'],[]),null);
  assert.equal(financialMemberIds(['current'],['former','former']),null);
  assert.equal(financialMemberIds(['current'],['']),null);
  assert.equal(expenseBalancesCents(['current'],expenses,splits),null);
  assert.equal(applyConfirmedPayments([{userId:'current',balanceCents:0}],confirmed),null);
});
