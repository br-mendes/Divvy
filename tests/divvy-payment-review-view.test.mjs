import assert from 'node:assert/strict';
import test from 'node:test';
import {balanceReadIssue,duplicateSettlementPairs,historyPaymentInRange,paymentDecisionDetailsMatch} from '../lib/divvyPaymentReviewView.ts';

test('classifies balance read failures without presenting raw messages',()=>{
 assert.deepEqual([401,403,404,200,503,undefined].map(balanceReadIssue),['session','access','access','invalid','error','error']);
});
test('detects duplicate direction pairs without confusing opposite directions',()=>{
 const a={fromUserId:'a',toUserId:'b'};
 assert.equal(duplicateSettlementPairs([a,{fromUserId:'b',toUserId:'a'}]),false);
 assert.equal(duplicateSettlementPairs([a,{...a,amountCents:3}]),true);
});
test('history date filter is inclusive and refuses an inverted interval',()=>{
 const day='2026-12-15';
 assert.equal(historyPaymentInRange(day,day,day),true);
 assert.equal(historyPaymentInRange(day,day,''),true);
 assert.equal(historyPaymentInRange(day,'','2026-12-14'),false);
 assert.equal(historyPaymentInRange(day,'2026-12-16','2026-12-14'),false);
});
test('decision receipt must carry the reviewed parties, amount and date',()=>{
 const expected={from_user_id:'payer',to_user_id:'recipient',amount_cents:1201,paid_on:'2026-12-15'};
 assert.equal(paymentDecisionDetailsMatch({record:{...expected,status:'confirmed'}},expected),true);
 for(const change of [{amount_cents:1202},{from_user_id:'other'},{to_user_id:'other'},{paid_on:'2026-12-16'}]) {
  assert.equal(paymentDecisionDetailsMatch({record:{...expected,...change}},expected),false);
 }
 assert.equal(paymentDecisionDetailsMatch({record:{status:'confirmed'}},expected),false);
});
