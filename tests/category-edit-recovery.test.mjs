import assert from 'node:assert/strict';
import test from 'node:test';
import { categoryEditReceipt, currentCategoryDraft } from '../lib/categoryEditRecovery.ts';

test('a category edit receipt must match the group, row and changed fields', () => {
  const patch = { name: 'Viagem', color: null };
  const category = { id: 'a', divvyid: 'group', ...patch };
  assert.equal(categoryEditReceipt({ category }, 'a', 'GROUP', patch), true);
  assert.equal(categoryEditReceipt({ category: { id: 'a', divvy_id: 'group', ...patch } }, 'a', 'group', patch), true);
  for (const change of [{ id: 'b' }, { divvyid: 'other' }, { name: 'Nome antigo' }, { color: 'azul' }, { color: undefined }]) {
    assert.equal(categoryEditReceipt({ category: {...category, ...change} }, 'a', 'group', patch), false);
  }
  assert.equal(categoryEditReceipt({ ok: true }, 'a', 'group', patch), false);
});

test('a refreshed list detects changed, archived and missing drafts but order-only changes are safe', () => {
  const original = { id: 'a', name: 'Casa', color: null };
  const current = { ...original, isarchived: false };
  assert.deepEqual(currentCategoryDraft(original, [{ ...current, sortorder: 2 }]), { kind: 'unchanged' });
  const renamed = { ...current, name: 'Viagem' };
  assert.deepEqual(currentCategoryDraft(original, [renamed]), {kind:'changed',current:renamed});
  assert.equal(currentCategoryDraft(original, [{...current,color:'#2563eb'}]).kind, 'changed');
  assert.equal(currentCategoryDraft(original, [{...current,isarchived:true}]).kind, 'unavailable');
  assert.equal(currentCategoryDraft(original, []).kind, 'unavailable');
});
