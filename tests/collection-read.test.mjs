import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readCollection } from '../lib/collectionRead.ts';

test('collection reads distinguish a real empty result from an error or unavailable history', async t => {
  const signal = new AbortController().signal;
  const request = () => readCollection('/fixture', 'periods', signal, 'No periods table found.');
  const mock = t.mock.method(globalThis, 'fetch', async () => Response.json({ periods: [] }));
  assert.deepEqual(await request(), { kind: 'ready', rows: [] });
  mock.mock.mockImplementation(async () => Response.json({ periods: [], note: 'No periods table found.' }));
  assert.deepEqual(await request(), { kind: 'unavailable' });
  mock.mock.mockImplementation(async () => Response.json({ periods: [] }, { status: 503 }));
  assert.deepEqual(await request(), { kind: 'error' });
  mock.mock.mockImplementation(async () => Response.json({ ok: false, periods: [] }));
  assert.deepEqual(await request(), { kind: 'error' });
  mock.mock.mockImplementation(async () => { throw new Error('offline'); });
  assert.deepEqual(await request(), { kind: 'error' });
});

test('a canceled read cannot return old expenses even after JSON parsing completes', async t => {
  const first = new AbortController();
  let finishFirst;
  let reachedJson;
  const parsing = new Promise(resolve => { reachedJson = resolve; });
  t.mock.method(globalThis, 'fetch', async (url, { signal }) =>
    url === '/old'
      ? { ok: true, json: () => { assert.equal(signal, first.signal); reachedJson(); return new Promise(resolve => { finishFirst = resolve; }); } }
      : Response.json({ expenses: [{ id: 'current' }] }));
  const pending = readCollection('/old', 'expenses', first.signal);
  await parsing;
  first.abort();
  const current = await readCollection('/new', 'expenses', new AbortController().signal);
  finishFirst({ expenses: [{ id: 'old' }] });
  assert.equal(await pending, undefined);
  assert.deepEqual(current, { kind: 'ready', rows: [{ id: 'current' }] });
});
