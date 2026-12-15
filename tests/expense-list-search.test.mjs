import assert from 'node:assert/strict';
import test from 'node:test';
import { registerHooks } from 'node:module';
const hook=registerHooks({resolve(s,c,n){return s.startsWith('./')&&!s.endsWith('.ts')?n(s+'.ts',c):n(s,c);}});
const { filterListedExpenses, listedExpenseCategoryOptions }=await import('../lib/expenseListSearch.ts');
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


test('category options count only loaded rows and use the same labels as the expense cards', () => {
  const localized = [{...rows[0],id:'d',category:'Alimentação'}, {...rows[1],id:'e',category:' '}];
  const options = listedExpenseCategoryOptions([...rows,...localized]);
  assert.deepEqual(options.map(({label,count})=>[label,count]), [
    ['Alimentação',2], ['Sem categoria informada',2], ['Transporte',1],
  ]);
  assert.deepEqual(filterListedExpenses([...rows,...localized], 'cafe', names, options[1].value).map(row=>row.id),['b','e']);
  assert.deepEqual(filterListedExpenses([...rows,...localized], 'joao', names, options[0].value).map(row=>row.id),['a','d']);
  assert.deepEqual(filterListedExpenses(rows,'joao',names,options[2].value),[]);
});
