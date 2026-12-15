import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const hook = registerHooks({ resolve(s,c,n) { return s.startsWith('./') && !s.endsWith('.ts') ? n(s+'.ts',c) : n(s,c); } });
const { categoryMoveOptions } = await import('../lib/categoryInteractionView.ts');
hook.deregister();

const rows = (...orders) => orders.map((sortorder, i) => ({ id: String(i), sortorder }));

test('normal list boundaries and lone categories do not warn about stored order', () => {
  assert.deepEqual(categoryMoveOptions(rows(10,20,30), 0), { up: false, down: true, hint: null });
  assert.deepEqual(categoryMoveOptions(rows(10,20,30), 1), { up: true, down: true, hint: null });
  assert.deepEqual(categoryMoveOptions(rows(10), 0), { up: false, down: false, hint: null });
});

test('unavailable neighbor moves report the right direction without changing swap rules', () => {
  let view = categoryMoveOptions(rows(10,20,30,30), 1);
  assert.equal(view.up, true);
  assert.equal(view.down, false);
  assert.match(view.hint, /descer/);
  view = categoryMoveOptions(rows(null,10,20), 1);
  assert.equal(view.up, false);
  assert.equal(view.down, true);
  assert.match(view.hint, /subir/);
  view = categoryMoveOptions(rows(10,10,10), 1);
  assert.equal(view.up, false);
  assert.equal(view.down, false);
  assert.match(view.hint, /Nenhuma troca possível/);
});
