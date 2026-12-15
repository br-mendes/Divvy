import assert from 'node:assert/strict';
import test from 'node:test';
import {settlementDecisionMatches,settlementDecisionTime} from '../lib/settlementDecisionDetails.ts';

const record = {id:'fixture',from_user_id:'payer',to_user_id:'recipient',paid_on:'2026-12-15',amount_cents:101,status:'pending'};
test('decision review must still describe the same exact cents, payment date and pending parties',()=>{
  const review={record,status:'confirmed'};
  assert.equal(settlementDecisionMatches(review,{...record}),true);
  for (const change of [{id:'other'},{from_user_id:'third'},{to_user_id:'third'},{paid_on:'2026-12-16'},
    {amount_cents:102},{status:'confirmed'},{status:'withdrawn'}]) {
    assert.equal(settlementDecisionMatches(review,{...record,...change}),false);
  }
  assert.equal(settlementDecisionMatches(review,undefined),false);
});

test('decision time requires explicit offset and can cross the calendar day in Brasília',()=>{
  assert.match(settlementDecisionTime('2026-12-15T01:45:52.123456+00:00').label,/14\/12\/2026.*22:45/);
  for (const value of [null,'2026-12-15','2026-12-15T01:45:52','2026-13-15T01:45:52Z']) {
    assert.equal(settlementDecisionTime(value),null);
  }
});
