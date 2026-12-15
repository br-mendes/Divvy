import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
const hook=registerHooks({resolve(s,c,n){return s.startsWith('.') && !s.match(/\.[a-z]+$/) ? n(s+'.ts',c) : n(s,c);}});
const { hasScopedExpenseRows } = await import('../lib/expenseListReceipt.ts');
const { readCollection } = await import('../lib/collectionRead.ts');
const { removedExpenseAllocationIds, exactRemainderForPayer } = await import('../lib/expenseAllocationDraft.ts');
const { expenseSplitPresentation, validExpenseSplits, savedViewerShare } = await import('../lib/expenseSplitDetails.ts');
const { displayedSplitPercentage, renderedSplitCopy } = await import('../lib/expenseSplitDisplayOptions.ts');
hook.deregister();

test('expense list receipt rows must belong to current group and have unique IDs and safe text fields',()=>{
  const row={id:'A',divvyId:'g',amount:'unavailable',description:null};
  assert.equal(hasScopedExpenseRows([row], 'g'),true);
  assert.equal(hasScopedExpenseRows([row], 'other'),false);
  assert.equal(hasScopedExpenseRows([row,{...row,id:'a'}], 'g'),false);
  assert.equal(hasScopedExpenseRows([{...row,category:123}], 'g'),false);
});

test('expiry reporting is opt-in; forbidden is still not generic and scope envelope is required',async t=>{
  const scoped={divvyId:'g',reportSignedOut:true};
  const signal=new AbortController().signal;
  const mocked=t.mock.method(globalThis,'fetch', async()=>Response.json({}, {status:401}));
  assert.deepEqual(await readCollection('/fixture','expenses',signal,undefined,scoped),{kind:'signed-out'});
  assert.deepEqual(await readCollection('/fixture','requests',signal,undefined,{divvyId:'g'}),{kind:'error'});
  mocked.mock.mockImplementation(async()=>Response.json({}, {status:403}));
  assert.deepEqual(await readCollection('/fixture','expenses',signal,undefined,scoped),{kind:'forbidden'});
  mocked.mock.mockImplementation(async()=>Response.json({ok:true,divvyId:'other',expenses:[]}));
  assert.deepEqual(await readCollection('/fixture','expenses',signal,undefined,scoped),{kind:'error'});
});

test('signed-in personal share is explicit, ordering handles saved zeros, and tiny cents differ from true zero',()=>{
  const rows=[{userid:'a',amount_cents:1000000},{userid:'b',amount_cents:0},{userid:'c',amount_cents:1}];
  assert.deepEqual(validExpenseSplits(rows),rows);
  assert.equal(validExpenseSplits([rows[0],{...rows[1],userid:'A'}]),null);
  const ordered=expenseSplitPresentation(rows,new Map(),'lowest');
  assert.deepEqual(ordered.entries.map(row=>row.userid),['b','c','a']);
  assert.equal(savedViewerShare(ordered.entries,'b').amount_cents,0);
  assert.equal(savedViewerShare(ordered.entries,undefined),null);
  assert.equal(savedViewerShare(ordered.entries,'other'),null);
  assert.equal(displayedSplitPercentage(0,0),'0%');
  assert.equal(displayedSplitPercentage(0,1),'< 0,01%');
  assert.match(renderedSplitCopy(ordered.entries.slice(0,2),true,String),/ · 0%\n.*< 0,01%$/);
  assert.equal(expenseSplitPresentation([rows[1]],new Map(),'saved').entries[0].percentageHundredths,0);
});

test('departures require review only when the current draft allocated to those participants',()=>{
  assert.deepEqual(removedExpenseAllocationIds('equal',['a'],new Set(['a','b']),{}),['b']);
  assert.deepEqual(removedExpenseAllocationIds('exact',['a'],new Set(),{a:'10',b:'0',c:'bad',d:'0,01'}),['c','d']);
  assert.deepEqual(removedExpenseAllocationIds('percentage',['a'],new Set(),{a:'33,33',b:'66,67'}),['b']);
});

test('exact balance shortcut offers only positive remaining cent amount to an eligible empty payer',()=>{
  assert.equal(exactRemainderForPayer('a',['a'],{},1),1);
  for (const disallowed of [null,0,-1,1.1]) assert.equal(exactRemainderForPayer('a',['a'],{},disallowed),null);
  assert.equal(exactRemainderForPayer('a',['b'],{},1),null);
  assert.equal(exactRemainderForPayer('a',['a'],{a:'0'},1),null);
});
