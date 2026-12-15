import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expenseWriteResult } from '../lib/expenseWriteResult.ts';

const group = 'aaaa1111-2222-4333-8444-555555555555';
const id = 'bbbb1111-2222-4333-8444-555555555555';

test('expense confirmation requires a server record in the expected group', () => {
  const saved = { ok: true, expense: {id, divvyid: group} };
  assert.deepEqual(expenseWriteResult(201, saved, group), {kind:'saved'});
  assert.deepEqual(expenseWriteResult(200, saved, group, id), {kind:'saved'});
  assert.deepEqual(expenseWriteResult(200, saved, group, group), {kind:'uncertain'});
  assert.deepEqual(expenseWriteResult(201, saved, id), {kind:'uncertain'});
  assert.deepEqual(expenseWriteResult(201, {ok:true,expense:{id:'not-an-id',divvyid:group}}, group), {kind:'uncertain'});
});

test('a known validation rejection permits correction; an ambiguous response is not a confirmation', () => {
  assert.deepEqual(expenseWriteResult(409, {ok:false,message:'Período bloqueado.'}, group),
    {kind:'rejected',message:'Período bloqueado.'});
  for (const [status, body] of [[201, {ok:true}], [200, {ok:false}], [502, null], [500, {ok:false}], [400, null]]) {
    assert.deepEqual(expenseWriteResult(status, body, group), {kind:'uncertain'});
  }
});
