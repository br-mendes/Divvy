import assert from 'node:assert/strict';
import test from 'node:test';
import { displayedSplitPercentage, matchingSplitShares, renderedSplitCopy } from '../lib/expenseSplitDisplayOptions.ts';

const rows = [
  {userid:'a',label:'Ágata Pereira',amount_cents:1234,percentageHundredths:3333},
  {userid:'b',label:'Integrante 2',amount_cents:2468,percentageHundredths:6667},
];

test('searches visible labels with normalization and never matches internal IDs', () => {
  assert.equal(matchingSplitShares(rows, '   '), rows);
  assert.deepEqual(matchingSplitShares(rows, 'pereira  AGATA'), [rows[0]]);
  assert.deepEqual(matchingSplitShares(rows, '2 integrante'), [rows[1]]);
  assert.deepEqual(matchingSplitShares(rows, 'b'), []);
});

test('only explicitly supplied breakdown entries and columns are copied', () => {
  const money = cents => 'R$ ' + (cents / 100).toFixed(2).replace('.', ',');
  assert.equal(displayedSplitPercentage(3333), '33,33%');
  assert.equal(renderedSplitCopy(rows.slice(1), false, money), 'Integrante 2 · R$ 24,68');
  assert.equal(renderedSplitCopy(rows, true, money), 'Ágata Pereira · R$ 12,34 · 33,33%\nIntegrante 2 · R$ 24,68 · 66,67%');
  assert.equal(renderedSplitCopy([{...rows[0],label:'Ana\nX'}],false,money), 'Ana X · R$ 12,34');
});
