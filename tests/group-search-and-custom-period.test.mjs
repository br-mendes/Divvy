import assert from 'node:assert/strict';
import { test } from 'node:test';
import { searchGroups } from '../lib/groupSearch.ts';
import { validateGroupPeriod } from '../lib/groupPeriod.ts';

test('group search ignores accent and case and matches terms across name and description', () => {
  const first = { name: 'São Paulo', description: 'Viagem de Férias' };
  const second = { name: 'Brasília', description: null };
  const groups = [first, second];
  assert.deepEqual(searchGroups(groups, '  SAO    ferias '), [first]);
  assert.deepEqual(searchGroups(groups, 'brasilia'), [second]);
  assert.deepEqual(searchGroups(groups, 'férias brasília'), []);
  assert.equal(searchGroups(groups, '  '), groups);
});

test('custom period rejects inverted or nonexistent dates and accepts optional bounds', () => {
  assert.match(validateGroupPeriod('2026-12-02', '2026-12-01'), /posterior/);
  assert.match(validateGroupPeriod('2026-02-29', ''), /válidas/);
  assert.match(validateGroupPeriod('0000-01-01', ''), /válidas/);
  assert.equal(validateGroupPeriod('2024-02-29', '2024-02-29'), null);
  assert.equal(validateGroupPeriod('', '2026-12-15'), null);
  assert.equal(validateGroupPeriod('2026-12-01', ''), null);
  assert.equal(validateGroupPeriod('', ''), null);
});
