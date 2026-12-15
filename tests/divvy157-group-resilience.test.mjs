import assert from 'node:assert/strict';
import test from 'node:test';
import { setTimeout } from 'node:timers/promises';
import { groupCreationRejection } from '../app/dashboard/create-divvy/groupCreationDraft.ts';
import { categoryEditReceipt } from '../lib/categoryEditRecovery.ts';
import { groupReadSignal } from '../lib/groupReadDeadline.ts';

test('only explicit group creation rejections unlock a draft without checking for a possible write', () => {
  assert.equal(groupCreationRejection(401, null), 'session');
  assert.equal(groupCreationRejection(400, {code:'VALIDATION'}), 'validation');
  for (const [status, body] of [[400, null], [403, {}], [500, {code:'VALIDATION'}], [201, {}]]) {
    assert.equal(groupCreationRejection(status, body), null);
  }
});

test('archiving and restoring require the exact category, group and requested status', () => {
  const archived = {id:'cat',divvy_id:'group',isarchived:true};
  const args = ['cat','group',{isarchived:true}];
  assert.equal(categoryEditReceipt({category:archived},...args), true);
  for (const change of [{id:'else'}, {divvy_id:'else'}, {isarchived:false}, {isarchived:undefined}]) {
    assert.equal(categoryEditReceipt({category:{...archived,...change}},...args), false);
  }
  assert.equal(categoryEditReceipt({category:{...archived,isarchived:false}},'cat','group',{isarchived:false}), true);
});

test('a group read can time out without looking like a navigation cancellation', async () => {
  const requests = new AbortController();
  const timeout = groupReadSignal(requests, 1);
  await setTimeout(15);
  assert.equal(timeout.reason?.name, 'TimeoutError');
  assert.equal(requests.signal.aborted, false);
  const cancelled = groupReadSignal(requests);
  requests.abort();
  assert.equal(cancelled.reason?.name, 'AbortError');
});
