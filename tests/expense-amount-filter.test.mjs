import assert from 'node:assert/strict';
import test from 'node:test';
import { registerHooks } from 'node:module';
const hook = registerHooks({resolve(s,c,n){return s.startsWith('.') && !s.match(/\.[a-z]+$/) ? n(s+'.ts',c) : n(s,c);}});
const { readExpenseAmountBounds, filterListedExpenseAmounts } = await import('../lib/expenseAmountFilter.ts');
hook.deregister();

test('amount filters accept optional localized inclusive bounds in integer cents', () => {
  assert.deepEqual(readExpenseAmountBounds({minimum:'0', maximum:'R$ 1.234,56'}), {bounds:{minimum:0,maximum:123456}});
  assert.deepEqual(readExpenseAmountBounds({minimum:'25,10', maximum:' '}), {bounds:{minimum:2510,maximum:null}});
  assert.deepEqual(readExpenseAmountBounds({minimum:'', maximum:'0,02'}), {bounds:{minimum:null,maximum:2}});
});
test('invalid and reversed ranges return the field that needs correction', () => {
  assert.equal(readExpenseAmountBounds({minimum:'1.000', maximum:'20'}).field,'minimum');
  assert.equal(readExpenseAmountBounds({minimum:'1', maximum:'-5'}).field,'maximum');
  assert.equal(readExpenseAmountBounds({minimum:'25,01', maximum:'25'}).field,'maximum');
  assert.equal(readExpenseAmountBounds({minimum:'25', maximum:'25,00'}).bounds.minimum, 2500);
});
test('matching keeps boundary values and preserves original order; absent range does not discard malformed rows', () => {
  const rows = [{amount:12.50}, {amount:'25.01'}, {amount:'12.49'}, {amount:'bad'}, {amount:'25.02'}];
  assert.deepEqual(filterListedExpenseAmounts(rows,{minimum:1250,maximum:2501}), rows.slice(0,2));
  assert.deepEqual(filterListedExpenseAmounts(rows,{minimum:null,maximum:1250}), [rows[0],rows[2]]);
  assert.equal(filterListedExpenseAmounts(rows,{minimum:null,maximum:null}),rows);
});
