import assert from 'node:assert/strict';
import test from 'node:test';
import { registerHooks } from 'node:module';
const hook = registerHooks({ resolve(s,c,n) { return s.startsWith('.') && !s.match(/\.[a-z]+$/) ? n(s + '.ts', c) : n(s,c); } });
const { expenseCardWindow, expenseLockFilter, expenseMonthlyBreakdown, lockedExpenseRows } = await import('../lib/expenseListInspection.ts');
hook.deregister();

const rows = [{locked:true}, {locked:false}, {locked:null}, {locked:'false'}, {}];
test('locking filters use explicit booleans, never a guess about unknown data', () => {
  assert.equal(expenseLockFilter('anything'), 'all');
  assert.equal(lockedExpenseRows(rows, 'all'), rows);
  assert.deepEqual(lockedExpenseRows(rows, 'locked'), [rows[0]]);
  assert.deepEqual(lockedExpenseRows(rows, 'unlocked'), [rows[1]]);
  assert.deepEqual(lockedExpenseRows(rows, 'unknown'), rows.slice(2));
});
test('list windows reset across scopes and never change the matched dataset', () => {
  const data = Array.from({length: 25}, (_, i) => i + 1);
  const initial = expenseCardWindow(data, 'other', {scope:'previous', limit:24});
  assert.deepEqual(initial.rows, data.slice(0, 12));
  assert.equal(initial.remaining, 13);
  const next = expenseCardWindow(data, 'other', {scope:'other', limit:initial.nextLimit});
  assert.deepEqual(next.rows, data.slice(0, 24));
  assert.equal(next.remaining, 1);
  assert.equal(data.length, 25);
});
test('monthly totals use civil dates, isolate unknown dates and never sum an invalid amount as zero', () => {
  const result = expenseMonthlyBreakdown([
    {date:'2026-01-01T00:00:00Z',amount:1.12},
    {date:'2026-01-31',amount:2.33},
    {date:'2026-02-05',amount:4},
    {date:'2026-02-28',amount:'unavailable'},
    {date:'2026-02-30',amount:5},
    {date:null,amount:1},
  ]);
  assert.deepEqual(result.map(x=>[x.month, x.count, x.cents]), [['2026-02',2,null], ['2026-01',2,345], ['',2,600]]);
  assert.equal(result[1].label, 'janeiro de 2026');
});
