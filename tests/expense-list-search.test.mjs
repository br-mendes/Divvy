import assert from 'node:assert/strict';
import test from 'node:test';
import { registerHooks } from 'node:module';
const hook=registerHooks({resolve(s,c,n){return s.startsWith('./')&&!s.endsWith('.ts')?n(s+'.ts',c):n(s,c);}});
const { filterListedExpenses }=await import('../lib/expenseListSearch.ts');
hook.deregister();

const rows = [
  {id:'a',description:'Café da manhã',category:'food',paidByUserId:'fixture-1'},
  {id:'b',description:'Café com leite',category:null,paidByUserId:'fixture-2'},
  {id:'c',description:null,category:'Transporte',paidByUserId:'fixture-3'},
];
const names = new Map([['fixture-1','João'],['fixture-2','Maria']]);

test('filters displayed labels without accents and preserves list order', () => {
  assert.deepEqual(filterListedExpenses(rows,'  CAFE   joao  ',names).map(r=>r.id),['a']);
  assert.deepEqual(filterListedExpenses(rows,'ALIMENTACAO',names).map(r=>r.id),['a']);
  assert.deepEqual(filterListedExpenses(rows,'café',names).map(r=>r.id),['a','b']);
});

test('blank search restores the list; missing labels and unmatched search are safe', () => {
  assert.equal(filterListedExpenses(rows,'  ',names),rows);
  assert.deepEqual(filterListedExpenses(rows,'fixture-3',names),[]);
  assert.deepEqual(filterListedExpenses(rows,'transporte',names).map(r=>r.id),['c']);
});
