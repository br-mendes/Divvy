import assert from 'node:assert/strict';
import test from 'node:test';
import {recurringLaunchMatches} from '../lib/recurringLaunchReview.ts';

const reviewed={id:'fixture',description:'Internet',amount_cents:2599,next_on:'2026-12-15',active:true,
  frequency:'monthly',every:1,category:'other',participant_ids:['ana','bia']};

test('allows the same due occurrence with exact cents and participants, irrespective of order',()=>{
  assert.equal(recurringLaunchMatches(reviewed,{...reviewed,participant_ids:['bia','ana']},'2026-12-15'),true);
  assert.equal(recurringLaunchMatches(reviewed,reviewed,'2026-12-14'),false);
  assert.equal(recurringLaunchMatches(reviewed,reviewed,''),false);
});

test('invalidates the review after a change in due occurrence, rule, or participants',()=>{
  for(const change of [{id:'different'},{next_on:'2026-12-14'},{amount_cents:2600},{active:false},
    {participant_ids:['ana','camila']},{participant_ids:['ana','ana']},{category:'food'},{every:2}]) {
    assert.equal(recurringLaunchMatches(reviewed,{...reviewed,...change},'2026-12-15'),false);
  }
  assert.equal(recurringLaunchMatches(reviewed,undefined,'2026-12-15'),false);
});
