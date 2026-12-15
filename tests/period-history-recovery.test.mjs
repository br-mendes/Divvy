import assert from 'node:assert/strict';
import test from 'node:test';
import { overlappingClosedPeriods, periodObservedAfterUncertainWrite } from '../lib/periodHistoryRecovery.ts';
import { registerHooks } from 'node:module';
const hook = registerHooks({resolve(s,c,n){return s.startsWith('./') && !s.endsWith('.ts') ? n(s+'.ts',c) : n(s,c);}});
const { historicalPeriodRange } = await import('../lib/periodPanel.ts');
hook.deregister();

const range = {from:'2026-12-01',to:'2026-12-10'};
const row = (id,status,from=range.from,to=range.to) => ({id,status,period_from:from,period_to:to});

test('identifies only other closed periods overlapping inclusive date boundaries',()=>{
  const adjacent = row('adjacent','closed','2026-12-10','2026-12-18');
  const rows=[row('original','closed'),adjacent,row('after','closed','2026-12-11','2027-01-01'),
    row('open','open'), row('invalid','closed','2026-02-31','2026-12-31')];
  assert.deepEqual(overlappingClosedPeriods(range,rows,historicalPeriodRange,'original'),[adjacent]);
});

test('reconciliation reports only recorded state, requiring exact range and reopen id',()=>{
  const close={action:'close',range}, reopen={action:'reopen',id:'original',range};
  assert.equal(periodObservedAfterUncertainWrite(reopen,[row('other','open')],historicalPeriodRange),'missing');
  assert.equal(periodObservedAfterUncertainWrite(reopen,[row('original','open')],historicalPeriodRange),'open');
  assert.equal(periodObservedAfterUncertainWrite(reopen,[row('original','closed')],historicalPeriodRange),'closed');
  assert.equal(periodObservedAfterUncertainWrite(close,[row('original','open'),row('other','closed')],historicalPeriodRange),'unclear');
  assert.equal(periodObservedAfterUncertainWrite(close,[row('original','closed','2026-12-01','2026-12-11')],historicalPeriodRange),'missing');
});
