import test from 'node:test';
import assert from 'node:assert/strict';
import { orderSettlementPage } from '../lib/settlementVisibleHistory.ts';

test('settlement sort never mutates the fetched page and preserves exact ties', () => {
  const rows = Object.freeze([
    { id: 'a', paid_on: '2026-11-01', amount_cents: 315 },
    { id: 'b', paid_on: '2026-12-01', amount_cents: 1 },
    { id: 'c', paid_on: '2026-12-01', amount_cents: 316 },
    { id: 'd', paid_on: '2026-10-31', amount_cents: 315 },
  ]);
  const ids = order => orderSettlementPage(rows, order).map(row => row.id);
  assert.deepEqual(ids('original'), ['a', 'b', 'c', 'd']);
  assert.deepEqual(ids('paid_recent'), ['b', 'c', 'a', 'd']);
  assert.deepEqual(ids('paid_oldest'), ['d', 'a', 'b', 'c']);
  assert.deepEqual(ids('highest'), ['c', 'a', 'd', 'b']);
  assert.deepEqual(ids('lowest'), ['b', 'a', 'd', 'c']);
  assert.deepEqual(rows.map(row => row.id), ['a', 'b', 'c', 'd']);
  assert.deepEqual(orderSettlementPage([], 'highest'), []);
});
