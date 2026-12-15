import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
const hook=registerHooks({resolve(s,c,n){return s==='./expenseAmountInput'?n(s+'.ts',c):n(s,c);}});
const { exactExpenseReview, currentExpenseParticipants } = await import('../lib/expenseFormReview.ts');
hook.deregister();

test('exact allocations accept Brazilian reais and report the exact remaining cents',()=>{
  assert.deepEqual(exactExpenseReview(130006,['a','b','c'],{a:'1.234,56',b:'65,49',c:'0,00'}),{
    invalid:[],rows:[{userid:'a',amount_cents:123456},{userid:'b',amount_cents:6549}],difference:1,
  });
  assert.equal(exactExpenseReview(100,['a'],{a:'1,01'}).difference,-1);
  assert.equal(exactExpenseReview(100,['a'],{a:'1,00'}).difference,0);
});

test('an ambiguous amount or former participant cannot silently affect the split',()=>{
  const review=exactExpenseReview(100,['active'],{active:'1.001',old:'0,99'});
  assert.deepEqual(review.invalid,['active']);
  assert.deepEqual(review.rows,[]);
  assert.equal(review.difference,null);
  assert.deepEqual(currentExpenseParticipants(['b','a'],new Set(['old','a','b'])),['b','a']);
});
