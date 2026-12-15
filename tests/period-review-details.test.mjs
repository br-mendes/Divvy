import assert from 'node:assert/strict';
import test from 'node:test';
import { registerHooks } from 'node:module';

const hook = registerHooks({resolve(s,c,n) {
  return s.startsWith('./') && !s.endsWith('.ts') ? n(s+'.ts',c) : n(s,c);
}});
const { monthOfSelectedPeriod } = await import('../lib/periodHistoryNavigation.ts');
const { historicalPeriodRange, confirmsPeriodChange } = await import('../lib/periodPanel.ts');
const { overlappingClosedPeriods } = await import('../lib/periodHistoryRecovery.ts');
hook.deregister();

test('suggests a history month only for a valid selected range in the same calendar month', () => {
  assert.equal(monthOfSelectedPeriod({from:'2026-12-01',to:'2026-12-31'}), '2026-12');
  assert.equal(monthOfSelectedPeriod({from:'2028-02-29',to:'2028-02-29'}), '2028-02');
  assert.equal(monthOfSelectedPeriod(null), '');
  for (const [from,to] of [['2026-12-31','2027-01-01'],
    ['2026-12-09','2026-12-08'], ['2026-02-29','2026-02-29']]) {
    assert.equal(monthOfSelectedPeriod({from,to}), '');
  }
});

test('shows closed intervals that intersect either bound, omitting the reviewed reopen interval', () => {
  const fixture = (id, period_from, period_to, status='closed') => ({id, period_from, period_to, status});
  const rows = [
    fixture('preceding','2026-12-01','2026-12-02'),
    fixture('left','2026-12-02','2026-12-03'),
    fixture('self','2026-12-03','2026-12-08'),
    fixture('right','2026-12-08','2026-12-10'),
    fixture('following','2026-12-09','2026-12-12'),
    fixture('open','2026-12-03','2026-12-08','open'),
  ];
  const range = {from:'2026-12-03',to:'2026-12-08'};
  assert.deepEqual(overlappingClosedPeriods(range, rows, historicalPeriodRange).map(row=>row.id),
    ['left','self','right']);
  assert.deepEqual(overlappingClosedPeriods(range, rows, historicalPeriodRange,'self').map(row=>row.id),
    ['left','right']);
});

test('requires a reopen receipt to contain the dates reviewed by the UI, not just the record ID', () => {
  const expected = { status:'open', id:'id-a', range:{from:'2026-12-03',to:'2026-12-08'} };
  const period = { status:'open', id:'id-a', period_from:'2026-12-03', period_to:'2026-12-08' };
  assert.equal(confirmsPeriodChange({ok:true, period}, expected), true);
  for (const mismatch of [{period_to:'2026-12-09'},{period_from:undefined},{id:'id-b'},{status:'closed'}]) {
    assert.equal(confirmsPeriodChange({ok:true, period:{...period,...mismatch}}, expected), false);
  }
});
