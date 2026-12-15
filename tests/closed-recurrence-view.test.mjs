import test from 'node:test';
import assert from 'node:assert/strict';
import {recurrenceProjectionReadState,setRecurrenceMonthsOpen,visibleProjectionAmount,recurrenceMonthView} from '../lib/recurrenceDetailView.ts';

test('a shared projection distinguishes expired session, denied access and an unavailable feature',()=>{
  assert.equal(recurrenceProjectionReadState(401),'session');
  assert.equal(recurrenceProjectionReadState(403),'forbidden');
  assert.equal(recurrenceProjectionReadState(404),'unavailable');
  assert.equal(recurrenceProjectionReadState(503),'error');
});
test('bulk disclosure changes only displayed months and does not mutate earlier state',()=>{
  const previous=new Set(['2026-12','2027-01']);
  const opened=setRecurrenceMonthsOpen(previous,['2027-02','2027-03'],true);
  assert.deepEqual([...opened],['2026-12','2027-01','2027-02','2027-03']);
  assert.deepEqual([...setRecurrenceMonthsOpen(opened,['2026-12','2027-02'],false)],['2027-01','2027-03']);
  assert.deepEqual([...previous],['2026-12','2027-01']);
});
test('month subtotal in cents is distinct from the full interval',()=>{
  const months=[{month:'2026-12',cents:1029},{month:'2027-01',cents:2071}];
  assert.equal(visibleProjectionAmount(months),3100);
  assert.equal(visibleProjectionAmount(recurrenceMonthView(months,'2027-01')),2071);
  assert.equal(visibleProjectionAmount(recurrenceMonthView(months,'2027-02')),0);
});
