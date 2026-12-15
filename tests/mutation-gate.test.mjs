import assert from 'node:assert/strict';
import test from 'node:test';
import { createMutationGate } from '../lib/mutationGate.ts';

test('one active operation, with independent panels',()=>{
  const a=createMutationGate(), b=createMutationGate();
  const end=a.begin();
  assert.equal(a.busy,true);
  assert.equal(a.begin(),null);
  const endB=b.begin();
  assert.equal(b.busy,true);
  end();
  assert.equal(a.busy,false);
  const next=a.begin();
  end();
  assert.equal(a.busy,true);
  next();
  endB();
  assert.equal(a.busy,false);
  assert.equal(b.busy,false);
});

test('envios simultâneos de uma despesa não executam duas gravações', async () => {
  const gate = createMutationGate();
  let calls = 0;
  let resolve;
  const write = new Promise(r => { resolve = r; });
  const submit = async () => {
    const end = gate.begin();
    if (!end) return false;
    try { calls++; await write; return true; } finally { end(); }
  };
  const first = submit();
  assert.equal(gate.busy,true);
  assert.equal(await submit(),false);
  assert.equal(calls,1);
  resolve();
  assert.equal(await first,true);
  assert.equal(gate.busy,false);
});
