import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  beginExpenseCreateAttempt, finishExpenseCreateAttempt, isExpenseRequestKey,
} from '../lib/expenseCreateAttempt.ts';

function storage(t, value) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage');
  Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'sessionStorage', previous);
    else delete globalThis.sessionStorage;
  });
}

test('the same expense can resume within the same tab and scope without storing its details', async t => {
  const data = new Map();
  storage(t, {
    getItem: key => data.get(key),
    setItem: (key, value) => data.set(key, value),
    removeItem: key => data.delete(key),
  });
  const body = '{"description":"Synthetic expense","amount":"10.01"}';
  const first = await beginExpenseCreateAttempt('person-1', 'group-1', body);
  assert.equal(isExpenseRequestKey(first.key), true);
  assert.deepEqual(await beginExpenseCreateAttempt('person-1', 'group-1', body), first);
  assert.notEqual((await beginExpenseCreateAttempt('person-2', 'group-1', body)).key, first.key);
  assert.notEqual((await beginExpenseCreateAttempt('person-1', 'group-2', body)).key, first.key);
  assert.notEqual((await beginExpenseCreateAttempt('person-1', 'group-1', '{"amount":"10.02"}')).key, first.key);
  assert.doesNotMatch(JSON.stringify([...data.entries()]), /Synthetic expense|10\.01/);
  finishExpenseCreateAttempt(first);
  assert.notEqual((await beginExpenseCreateAttempt('person-1', 'group-1', body)).key, first.key);
});

test('an unavailable storage backend still allows retries in the open form', async t => {
  storage(t, { getItem() { throw new Error('storage disabled'); } });
  const body = '{"description":"Synthetic expense"}';
  const first = await beginExpenseCreateAttempt('person-1', 'group-1', body);
  assert.equal(isExpenseRequestKey(first.key), true);
  assert.equal(first.body, body);
  assert.doesNotThrow(() => finishExpenseCreateAttempt(first));
});
