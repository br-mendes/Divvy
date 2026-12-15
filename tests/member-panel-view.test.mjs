import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {joinedLabel,sortMemberRows,isMemberSelf} from '../lib/memberPanelView.ts';
import {readGroupOverview} from '../lib/groupOverview.ts';

test('order members by email or joined date without mutating the input',()=>{
  const a={email:'z@example.test',joinedat:'2026-12-15T01:00:00Z'};
  const b={email:'a@example.test',joinedat:'2026-12-10T19:00:00-03:00'};
  const c={email:null,joinedat:null};
  const d={email:'b@example.test',joinedat:'2026-02-30'};
  const source=Object.freeze([a,c,d,b]);
  assert.deepEqual(sortMemberRows(source,'recent'),[a,b,d,c]);
  assert.deepEqual(sortMemberRows(source,'email'),[b,d,a,c]);
  assert.equal(sortMemberRows(source,'default'),source);
  assert.equal(joinedLabel('2026-02-30'),undefined);
  assert.equal(joinedLabel('2026-12-15T01:00:00Z'),joinedLabel('2026-12-14'));
});
test('self marker requires the authenticated account from this group response',async t=>{
  const signal=new AbortController().signal;
  t.mock.method(globalThis,'fetch',async()=>Response.json({ok:true,group:{id:'g-1'},members:[],userId:'SELF'}));
  const match=await readGroupOverview('g-1',signal);
  assert.equal(isMemberSelf('self',match.userId),true);
  assert.equal(isMemberSelf('other',match.userId),false);
  assert.equal(isMemberSelf('self'),false);
  assert.deepEqual(await readGroupOverview('g-2',signal),{kind:'error'});
});
test('requires explicit accessible review and keeps the removal receipt checks',()=>{
  const ui=readFileSync(new URL('../components/groups/MembersPanel.tsx',import.meta.url),'utf8');
  assert.doesNotMatch(ui,/window\.(?:confirm|prompt)\(/);
  assert.match(ui,/<dialog\b[\s\S]*aria-labelledby/);
  assert.match(ui,/viewerId && !self && <button/);
  assert.match(ui,/verifyMemberGone/);
});
