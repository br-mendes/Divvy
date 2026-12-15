import test from 'node:test';
import assert from 'node:assert/strict';
import { categorySwapAt } from '../lib/categoryReorder.ts';

const z = {id:'z', sortorder:0};
const a = {id:'a', sortorder:-10};
const b = {id:'b', sortorder:20};
const n = {id:'n', sortorder:null};
const t = {id:'t', sortorder:0};

test('nenhuma troca em bordas, posições nulas ou empates', () => {
  assert.equal(categorySwapAt([a,z,b], 0, 'up'), null);
  assert.equal(categorySwapAt([a,z,b], 2, 'down'), null);
  assert.equal(categorySwapAt([a,n,b], 0, 'down'), null);
  assert.equal(categorySwapAt([a,n,b], 1, 'down'), null);
  assert.equal(categorySwapAt([a,z,t,b], 1, 'down'), null);
  assert.equal(categorySwapAt([a,z,t,b], 3, 'up'), null);
  assert.equal(categorySwapAt([a,z,n,b], 0, 'down'), null);
});

test('zero é posição válida e a troca conserva a direção e os valores', () => {
  assert.deepEqual(categorySwapAt([a,z,b], 0, 'down'), {
    firstId:'a', secondId:'z', firstOrder:-10, secondOrder:0,
  });
  assert.deepEqual(categorySwapAt([a,z,b], 2, 'up'), {
    firstId:'b', secondId:'z', firstOrder:20, secondOrder:0,
  });
});
