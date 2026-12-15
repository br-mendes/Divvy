import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readGroupOverview } from '../lib/groupOverview.ts';

test('group details distinguish session, access and network errors from valid data', async t => {
  const signal = new AbortController().signal;
  const response = t.mock.method(globalThis, 'fetch', async () => Response.json({}, { status: 401 }));
  assert.deepEqual(await readGroupOverview('group-1', signal), { kind: 'signed-out' });
  for (const code of [403, 404]) {
    response.mock.mockImplementation(async () => Response.json({}, { status: code }));
    assert.deepEqual(await readGroupOverview('group-1', signal), { kind: 'unavailable' });
  }
  response.mock.mockImplementation(async () => { throw new Error('offline'); });
  assert.deepEqual(await readGroupOverview('group-1', signal), { kind: 'error' });
  response.mock.mockImplementation(async () => Response.json({ group: { id: 'group-1' } }));
  assert.deepEqual(await readGroupOverview('group-1', signal), { kind: 'error' });
  response.mock.mockImplementation(async () => Response.json({ group: { id: 'group-2' }, members: [] }));
  assert.deepEqual(await readGroupOverview('group-1', signal), { kind: 'error' });
  response.mock.mockImplementation(async () => Response.json({ group: { id: 'group-1', title: 'Viagem' }, members: [] }));
  assert.deepEqual(await readGroupOverview('group-1', signal),
    { kind: 'ready', group: { id: 'group-1', title: 'Viagem' }, members: [] });
});

test('a canceled group lookup never publishes the previous group', async t => {
  const controller = new AbortController();
  t.mock.method(globalThis, 'fetch', async () => {
    controller.abort();
    return Response.json({ group: { id: 'group-1' }, members: [] });
  });
  assert.equal(await readGroupOverview('group-1', controller.signal), undefined);
});
