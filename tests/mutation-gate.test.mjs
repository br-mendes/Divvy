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
