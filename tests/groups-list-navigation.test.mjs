import assert from 'node:assert/strict';
import test from 'node:test';
import { groupTypesWithSelection } from '../lib/groupsListNavigation.ts';

test('a selected type stays explicitly selected if the refreshed list no longer includes it', () => {
  const options = [{value:'home',label:'Casa'}];
  assert.equal(groupTypesWithSelection(options, 'home', 'Casa'), options);
  assert.equal(groupTypesWithSelection(options, '', null), options);
  assert.deepEqual(groupTypesWithSelection(options, 'travel', 'Viagem'),
    [...options, {value:'travel',label:'Viagem (sem grupos)'}]);
  assert.equal(options.length, 1);
});
