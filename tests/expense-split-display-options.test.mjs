import assert from 'node:assert/strict';
import test from 'node:test';
import { displayedSplitPercentage, matchingSplitShares, renderedSplitCopy, shownSplitSubtotal } from '../lib/expenseSplitDisplayOptions.ts';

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


test('shows a subtotal only for a nonempty subset in validated cents', () => {
  assert.equal(shownSplitSubtotal(rows.slice(0, 1), 2), 1234);
  assert.equal(shownSplitSubtotal(rows, 2), null);
  assert.equal(shownSplitSubtotal([], 2), null);
});

test('a tiny positive share is never displayed or copied as nil', () => {
  assert.equal(displayedSplitPercentage(0), '< 0,01%');
  assert.equal(displayedSplitPercentage(1), '0,01%');
  assert.match(renderedSplitCopy([{...rows[0], percentageHundredths:0}], true, String), /< 0,01%$/);
});
