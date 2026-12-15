import assert from 'node:assert/strict';
import test from 'node:test';
import { sortActiveDashboardGroups } from '../lib/dashboardActiveSort.ts';

test('preserva a ordem original do painel por padrão', () => {
  const rows = [{ name: 'Zebra' }, { name: 'Amigos' }];
  assert.deepEqual(sortActiveDashboardGroups(rows, 'newest'), rows);
  assert.deepEqual(sortActiveDashboardGroups([], 'name'), []);
});

test('ordena nomes em pt-BR, usa ordem natural e não altera a lista de origem', () => {
  const rows = [
    { id: 'b', name: 'Viagem 10' },
    { id: 'c', name: 'Água' },
    { id: 'd', name: 'Viagem 2' },
    { id: 'a', name: 'agua' },
  ];
  assert.deepEqual(sortActiveDashboardGroups(rows, 'name').map((row) => row.id), ['c', 'a', 'd', 'b']);
  assert.deepEqual(rows.map((row) => row.id), ['b', 'c', 'd', 'a']);
});
