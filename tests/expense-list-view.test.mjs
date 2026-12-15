import assert from 'node:assert/strict';
import test from 'node:test';
import { registerHooks } from 'node:module';
const hook=registerHooks({resolve(s,c,n){return s.startsWith('./')&&!s.endsWith('.ts')?n(s+'.ts',c):n(s,c);}});
const { expenseListView, expenseSort, listedExpensePayers }=await import('../lib/expenseListView.ts');
hook.deregister();

const rows = [
  {id:'a',date:'2026-12-15T00:30:00+14:00',amount:0.1,paidByUserId:'1'},
  {id:'b',date:'2026-12-14',amount:0.2,paidByUserId:null},
  {id:'c',date:'2026-11-01',amount:45.99,paidByUserId:'1'},
  {id:'d',date:'2026-12-00',amount:9,paidByUserId:'2'},
];
const ids = view => view.rows.map(row => row.id);

test('filters by selected payer, including the distinct no-payer option, and does not expose unknown IDs in labels',()=>{
  const options=listedExpensePayers(rows, new Map([['1','Clara']]));
  assert.deepEqual(options.map(({label,count})=>[label,count]),[
    ['Clara',2],['Integrante não identificado (1)',1],['Sem pagador informado',1],
  ]);
  assert.deepEqual(ids(expenseListView(rows,options[0].value,'original')),['a','c']);
  assert.deepEqual(ids(expenseListView(rows,options[2].value,'original')),['b']);
});

test('sorts by exact value or civil date with unavailable data last and original order unchanged',()=>{
  const incomplete=[{...rows[0],id:'x',date:null,amount:null},...rows];
  assert.deepEqual(ids(expenseListView(incomplete,'','oldest')),['c','b','a','x','d']);
  assert.deepEqual(ids(expenseListView(incomplete,'','highest')),['c','d','b','a','x']);
  assert.deepEqual(ids(expenseListView(incomplete,'','lowest')),['a','b','d','c','x']);
  assert.deepEqual(ids(expenseListView(incomplete,'',expenseSort('invalid'))),['x','a','b','c','d']);
});

test('subtotal adds only listed rows in integer cents and never shows an incomplete or overflowing total',()=>{
  assert.equal(expenseListView(rows.slice(0,2),'','highest').subtotal,30);
  assert.equal(expenseListView(rows,'"1"','original').subtotal,4609);
  assert.equal(expenseListView([...rows,{amount:'2.001'}],'','original').subtotal,null);
  assert.equal(expenseListView([{amount:'90071992547409.91'},{amount:1}],'','original').subtotal,null);
});
