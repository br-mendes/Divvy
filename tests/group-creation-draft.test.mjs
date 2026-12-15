import assert from 'node:assert/strict';
import test from 'node:test';
import { groupCreationDraft } from '../app/dashboard/create-divvy/groupCreationDraft.ts';

test('group creation trims its name and optional description without forcing a description', () => {
  assert.equal(groupCreationDraft('  ', 'descrição', 'trip', false, true), null);
  assert.deepEqual(groupCreationDraft(' Viagem ', '  roteiro\n da equipe  ', 'trip', true, true),
    { name: 'Viagem', description: 'roteiro\n da equipe', type: 'trip', is_fixed: true });
  assert.deepEqual(groupCreationDraft('Casa', '  ', 'home', true, true),
    { name: 'Casa', type: 'home', is_fixed: false });
});

test('group creation keeps old payload when the recurrence flag is off', () => {
  assert.deepEqual(groupCreationDraft(' Divvy ', '', 'group', true, false),
    { name: 'Divvy', type: 'group' });
});
