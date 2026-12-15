import assert from 'node:assert/strict';
import test from 'node:test';
import { registerHooks } from 'node:module';
const hook=registerHooks({resolve(s,c,n){return s.startsWith('./')&&!s.endsWith('.ts')?n(s+'.ts',c):n(s,c);}});
const {periodOverlapsMonth,periodDestination,periodReviewMatches}=await import('../lib/periodHistoryNavigation.ts');
hook.deregister();

const range={from:'2026-11-28',to:'2027-01-03'};
const recorded={id:'x',status:'closed',period_from:range.from,period_to:range.to};
test('finds periods spanning the month, not just those starting that month',()=>{
  for(const month of ['2026-11','2026-12','2027-01']) assert.equal(periodOverlapsMonth(range,month),true);
  for(const month of ['2026-10','2027-02','2027-13']) assert.equal(periodOverlapsMonth(range,month),false);
  assert.equal(periodOverlapsMonth(null,'2026-12'),false);
});
test('period links scope to the original group, dates and selected tab',()=>{
  assert.equal(periodDestination('one/group',range,'balances'),'/groups/one%2Fgroup?tab=balances&from=2026-11-28&to=2027-01-03');
  assert.equal(periodDestination('a',range,'expenses'),'/groups/a?tab=expenses&from=2026-11-28&to=2027-01-03');
});
test('period review rejects changed range/status and duplicate closing',()=>{
  const close={action:'close',range}, reopen={action:'reopen',id:'x',range};
  assert.equal(periodReviewMatches(close,range,[]),true);
  assert.equal(periodReviewMatches(close,range,[recorded]),false);
  assert.equal(periodReviewMatches(close,{...range,to:'2027-01-02'},[]),false);
  assert.equal(periodReviewMatches(reopen,null,[recorded]),true);
  assert.equal(periodReviewMatches(reopen,null,[{...recorded,status:'open'}]),false);
  assert.equal(periodReviewMatches(reopen,null,[{...recorded,id:'other'}]),false);
});
