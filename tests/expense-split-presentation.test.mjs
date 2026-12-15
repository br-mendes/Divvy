import assert from 'node:assert/strict';
import test from 'node:test';
import { compareExpenseSplitTotal, expenseSplitPresentation, validExpenseSplits } from '../lib/expenseSplitDetails.ts';

test('compares totals and reports direction without treating missing values as zero', () => {
  assert.deepEqual(compareExpenseSplitTotal(300, 300), {kind:'equal'});
  assert.deepEqual(compareExpenseSplitTotal(301, 300), {kind:'over',cents:1});
  assert.deepEqual(compareExpenseSplitTotal(299, 300), {kind:'short',cents:1});
  assert.deepEqual(compareExpenseSplitTotal(300, null), {kind:'unknown'});
});

test('sorting never renumbers unidentified members or changes saved values and ordering', () => {
  const rows = validExpenseSplits([{userid:'x', amount_cents:1},{userid:'y', amount_cents:2},{userid:'z', amount_cents:3}]);
  const names = new Map([['y', 'Ágata'], ['z', 'Zeca']]);
  const byName = expenseSplitPresentation(rows, names, 'name');
  assert.deepEqual(byName.entries.map(row => row.label), ['Ágata','Integrante 1','Zeca']);
  const byAmount = expenseSplitPresentation(rows, names, 'amount');
  assert.deepEqual(byAmount.entries.map(row => row.amount_cents), [3,2,1]);
  assert.equal(byAmount.total, 6);
  assert.deepEqual(rows.map(row => row.amount_cents), [1,2,3]);
});

test('percentages are independently rounded without changing amounts, even for large valid cent values', () => {
  const rows = [{userid:'a',amount_cents:1}, {userid:'b',amount_cents:2}];
  assert.deepEqual(expenseSplitPresentation(rows, new Map(), 'saved').entries.map(item => item.percentageHundredths),[3333,6667]);
  const large = validExpenseSplits([{userid:'a',amount_cents:Number.MAX_SAFE_INTEGER-1},{userid:'b',amount_cents:1}]);
  assert.deepEqual(expenseSplitPresentation(large, new Map(), 'saved').entries.map(item => item.percentageHundredths),[10000,0]);
  assert.deepEqual(expenseSplitPresentation([], new Map(), 'saved'), {entries:[],total:0});
});
