import assert from 'node:assert/strict';
import test from 'node:test';
import {canShowLastSettlementPage,settlementHistoryFailure} from '../lib/settlementHistoryLoad.ts';

test('separates a missing session, forbidden access and transient history failure',()=>{
  assert.equal(settlementHistoryFailure(401),'session');
  assert.equal(settlementHistoryFailure(403),'forbidden');
  assert.equal(settlementHistoryFailure(404),'not-found');
  assert.equal(settlementHistoryFailure(400),'not-found');
  assert.equal(settlementHistoryFailure(503),'unavailable');
});
test('only the same verified page can remain read-only after a failed refresh',()=>{
  const current='["awaiting_me","second"]';
  assert.equal(canShowLastSettlementPage('unavailable',current,current),true);
  assert.equal(canShowLastSettlementPage('invalid',current,current),true);
  for (const failure of ['forbidden','session','not-found',null]) assert.equal(canShowLastSettlementPage(failure,current,current),false);
  for (const old of [null,'["all","second"]','["awaiting_me",null]'])
    assert.equal(canShowLastSettlementPage('unavailable',old,current),false);
});
