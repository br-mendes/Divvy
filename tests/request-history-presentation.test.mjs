import test from 'node:test';
import assert from 'node:assert/strict';
import { filterRequestHistory, requestHistoryDate } from '../lib/requestHistoryPresentation.ts';
test('separa pendentes e decididas sem mudar a ordem do histórico', () => {
  const rows = [{ status: 'approved' }, { status: 'pending' }, { status: 'rejected' }, { status: 'cancelled' }];
  assert.deepEqual(filterRequestHistory(rows, 'all'), rows);
  for (const row of rows) assert.deepEqual(filterRequestHistory(rows, row.status), [row]);
  assert.deepEqual(filterRequestHistory([], 'pending'), []);
});
test('data do histórico usa Brasília e não inventa datas inválidas', () => {
  assert.equal(requestHistoryDate('2026-12-15T02:00:00Z'), '14/12/2026, 23:00');
  assert.equal(requestHistoryDate('invalid'), null);
  assert.equal(requestHistoryDate(null), null);
});
