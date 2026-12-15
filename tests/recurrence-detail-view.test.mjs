import assert from 'node:assert/strict';
import test from 'node:test';
import { recurringParticipantDetails, recurrenceMonthView } from '../lib/recurrenceDetailView.ts';
import { monthlyRecurrenceBreakdown } from '../lib/recurrencePresentation.ts';

test('identifies only participants supplied by the group membership, without leaking missing ids',()=>{
  const found=recurringParticipantDetails(['b','missing','a','missing','b'],new Map([['a','Ana'],['b','Bia'],['unrelated','Outro']]));
  assert.deepEqual(found,{known:[{id:'b',label:'Bia'},{id:'a',label:'Ana'}],unavailable:1});
});

test('limiting displayed months does not alter member or whole-interval cents',()=>{
  const breakdown=monthlyRecurrenceBreakdown([
    {month:'2026-12',memberId:'a',cents:509},{month:'2026-12',memberId:'b',cents:70},
    {month:'2027-01',memberId:'b',cents:55},{month:'2027-02',memberId:'a',cents:1},
  ],'a');
  assert.deepEqual(recurrenceMonthView(breakdown.months,'2027-01'),[]);
  assert.equal(recurrenceMonthView(breakdown.months,'2026-12')[0].cents,509);
  assert.equal(recurrenceMonthView(breakdown.months,'').length,2);
  assert.equal(breakdown.visibleTotal,510);
  assert.equal(breakdown.totals.get('b'),125);
});
