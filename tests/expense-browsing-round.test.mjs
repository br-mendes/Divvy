import assert from 'node:assert/strict';
import test from 'node:test';
import { registerHooks } from 'node:module';
const hook = registerHooks({ resolve(s,c,n) { return s.startsWith('./') && !s.endsWith('.ts') ? n(s+'.ts',c) : n(s,c); } });
const {expenseListView, expenseSort} = await import('../lib/expenseListView.ts');
const {compareExpenseSplitTotal, savedViewerShare} = await import('../lib/expenseSplitDetails.ts');
const {renderedSplitCopy} = await import('../lib/expenseSplitDisplayOptions.ts');
hook.deregister();

test('recent expenses sort by valid recorded civil day, without changing ties or moving missing dates up', () => {
  const rows = [
    {id:'unknown', date:null, amount:1},
    {id:'before', date:'2026-12-14', amount:1},
    {id:'late', date:'2026-12-15T00:05:00+14:00', amount:1},
    {id:'equal', date:'2026-12-15T23:59:00-10:00', amount:1},
    {id:'civil', date:'2026-12-31T00:00:00Z', amount:1},
    {id:'invalid-day', date:'2026-11-31', amount:1},
  ];
  // Timestamp suffix is deliberately immaterial to this civil-date list.
  assert.deepEqual(expenseListView(rows, '', expenseSort('newest')).rows.map(row => row.id),
    ['civil','late','equal','before','unknown','invalid-day']);
  assert.equal(rows[0].id,'unknown');
});

test('an unavailable expense amount leaves the split comparison unknown rather than reporting a mismatch', () => {
  assert.deepEqual(compareExpenseSplitTotal(120, null), {kind:'unknown'});
  assert.deepEqual(compareExpenseSplitTotal(120, 121), {kind:'short', cents:1});
});

test('recorded zero share is distinct from no share and absent viewer', () => {
  const rows = [{userid:'viewer', amount_cents:0}];
  assert.equal(savedViewerShare(rows, 'viewer')?.amount_cents, 0);
  assert.equal(savedViewerShare(rows, 'other'), null);
  assert.equal(savedViewerShare(rows, undefined), null);
});

test('manual fallback copy uses the same filtered rows and displayed percent option', () => {
  const row = {label:'Nome\nCompleto', amount_cents:1, percentageHundredths:0};
  const money = cents => 'cents=' + cents;
  assert.equal(renderedSplitCopy([row],true,money), 'Nome Completo · cents=1 · < 0,01%');
  assert.equal(renderedSplitCopy([row],false,money), 'Nome Completo · cents=1');
});
