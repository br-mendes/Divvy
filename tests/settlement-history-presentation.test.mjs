import assert from 'node:assert/strict';
import test from 'node:test';
import { emptySettlementHistoryMessage, historyViews } from '../lib/settlementHistory.ts';

test('first empty page describes the selected settlement filter', () => {
  assert.match(emptySettlementHistoryMessage('all',1), /registrado neste grupo/);
  assert.match(emptySettlementHistoryMessage('awaiting_me',1), /sua confirmação/);
  assert.match(emptySettlementHistoryMessage('confirmed',1), /confirmado neste grupo/);
  assert.equal(new Set(Object.keys(historyViews).map(view => emptySettlementHistoryMessage(view,1))).size, 6);
});

test('empty older pages do not imply the entire settlement history is empty', () => {
  for (const view of Object.keys(historyViews)) {
    assert.match(emptySettlementHistoryMessage(view,2), /nesta página.*Anteriores/);
    assert.doesNotMatch(emptySettlementHistoryMessage(view,2), /nenhum acerto aguarda sua confirmação/i);
  }
});
