import test from 'node:test';
import assert from 'node:assert/strict';
import {readGroupPeriodQuery,updateGroupPeriodQuery} from '../lib/groupPeriod.ts';
import {exportPeriod} from '../lib/expenseCsv.ts';

test('expense period links and screen CSV agree on valid, open and invalid dates',()=>{
  for (const search of ['', 'from=&to=', 'to=2024-02-29', 'tab=expenses&from=2026-01-01',
    'from=2026-12-01&to=2026-12-01', 'from=2026-12-02&to=2026-12-01', 'from=2026-02-29',
    'from=2026-12-01&from=2026-12-01', 'to=&to=2026-12-02', 'from=invalid', 'to=0000-12-01']) {
    const query=new URLSearchParams(search);
    const range=readGroupPeriodQuery(query), csv=exportPeriod(query);
    assert.equal(Boolean(range.issue),!csv,search);
    if(csv) assert.deepEqual(exportPeriod(range.params),csv);
    else assert.equal(range.params.size,0,search);
  }
});
test('invalid or duplicated inputs are not prefilled with an arbitrary surviving bound',()=>{
  const query=new URLSearchParams('from=2026-02-30&to=2026-01-01');
  assert.deepEqual([readGroupPeriodQuery(query).from,readGroupPeriodQuery(query).to],['','2026-01-01']);
  assert.match(readGroupPeriodQuery(new URLSearchParams('from=x&from=y')).issue,/repetidas/);
  assert.equal(readGroupPeriodQuery(new URLSearchParams('from=2026-01-01&from=2026-01-02')).from,'');
});
test('repair clears duplicated bounds without losing the current tab or unrelated parameters',()=>{
  const query=new URLSearchParams('tab=expenses&from=x&to=&from=y&view=cards');
  const repaired=new URLSearchParams(updateGroupPeriodQuery(query,'2026-12-01',''));
  assert.deepEqual(repaired.getAll('from'),['2026-12-01']);
  assert.equal(repaired.has('to'),false);
  assert.equal(repaired.get('tab'),'expenses');
  assert.equal(repaired.get('view'),'cards');
  assert.equal(readGroupPeriodQuery(repaired).issue,null);
  assert.equal(updateGroupPeriodQuery(new URLSearchParams('from=x&to=y'),'',''),'');
});
