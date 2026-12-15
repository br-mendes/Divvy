import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';
const hooks=registerHooks({resolve(specifier,ctx,next){
  if(specifier==='./expenseCsv')return next(fileURLToPath(new URL('./expenseCsv.ts',ctx.parentURL)),ctx);
  return next(specifier,ctx);
}});
const { selectedClosingRange, confirmsPeriodChange } = await import('../lib/periodPanel.ts');
hooks.deregister();

test('closing requires two real, ordered, unique dates', () => {
  for(const query of ['from=2026-12-01','from=2026-02-30&to=2026-03-01',
    'from=2026-12-10&to=2026-12-01','from=2026-12-01&from=2026-12-02&to=2026-12-14']) {
    assert.equal(selectedClosingRange(new URLSearchParams(query)),null);
  }
  assert.deepEqual(selectedClosingRange(new URLSearchParams('from=2026-12-01&to=2026-12-01')),
    {from:'2026-12-01',to:'2026-12-01'});
});
test('HTTP success is insufficient without the matching period receipt', () => {
  const range={from:'2026-12-01',to:'2026-12-14'};
  const closed={ok:true,period:{id:'fixture',status:'closed',period_from:range.from,period_to:range.to}};
  assert.equal(confirmsPeriodChange(closed,{status:'closed',range}),true);
  assert.equal(confirmsPeriodChange({ok:true},{status:'closed',range}),false);
  assert.equal(confirmsPeriodChange(closed,{status:'closed',range:{...range,to:'2026-12-15'}}),false);
  assert.equal(confirmsPeriodChange(closed,{status:'open',id:'fixture'}),false);
  const opened={ok:true,period:{id:'fixture', status:'open'}};
  assert.equal(confirmsPeriodChange(opened,{status:'open',id:'fixture'}),true);
  assert.equal(confirmsPeriodChange(opened,{status:'open',id:'other'}),false);
});
