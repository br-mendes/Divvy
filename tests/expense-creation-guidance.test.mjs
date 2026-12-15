import assert from 'node:assert/strict';
import test from 'node:test';
import { registerHooks } from 'node:module';
const hook = registerHooks({ resolve(s, c, n) {
  return s.startsWith('./') && !s.endsWith('.ts') ? n(s + '.ts', c) : n(s, c);
}});
const { expenseDateShortcut, expenseDefaultParticipants, expensePercentageProgress } = await import('../lib/expenseCreationGuidance.ts');
hook.deregister();

test('date shortcuts use Brasília and move across month and year boundaries', () => {
  const now = new Date('2027-01-01T01:59:59Z');
  assert.equal(expenseDateShortcut(0, now), '2026-12-31');
  assert.equal(expenseDateShortcut(-1, now), '2026-12-30');
  assert.equal(expenseDateShortcut(-1, new Date('2027-01-01T03:00:00Z')), '2026-12-31');
});

test('percentage guidance reports precise shortage or excess and flags invalid current rows only', () => {
  assert.equal(expensePercentageProgress(['a','b'], {a:'33,33', b:'66.66', stale:'100'}).difference, 1);
  assert.equal(expensePercentageProgress(['a','b'], {a:'33,35', b:'66.66'}).difference, -1);
  assert.equal(expensePercentageProgress(['a','b'], {a:'33,34', b:'66.66'}).difference, 0);
  assert.deepEqual(expensePercentageProgress(['a','b','c'], {a:'100.01', b:'-1', c:'0.005'}), {
    invalid: new Set(['a','b','c']), difference: null,
  });
});

test('default payer is the current member if possible and default participant order is stable', () => {
  assert.deepEqual(expenseDefaultParticipants(['b','a'], 'a'), { payer:'a', participants:new Set(['b','a']) });
  assert.deepEqual(expenseDefaultParticipants(['b','a'], 'former'), { payer:'b', participants:new Set(['b','a']) });
  assert.deepEqual(expenseDefaultParticipants([], 'former'), { payer:'', participants:new Set() });
});
