import test from 'node:test';
import assert from 'node:assert/strict';
import { groupHeaderDate } from '../lib/groupHeaderDate.ts';

test('uses Brasília for explicit instants, preserving date-only creation values',()=>{
  assert.equal(groupHeaderDate('2026-12-15T02:30:00.123Z'),'14/12/2026');
  assert.equal(groupHeaderDate('2026-12-15T03:00:00+00:00'),'15/12/2026');
  assert.equal(groupHeaderDate('2026-12-15'),'15/12/2026');
  assert.equal(groupHeaderDate('2026-12-15T02:00:00'),'15/12/2026');
});
test('does not show misleading creation dates when absent or invalid',()=>{
  for(const invalid of [null,undefined,123,'', '2026-12-15T29:00:00','2026-02-30','2026-02-30T02:00:00Z']){
    assert.equal(groupHeaderDate(invalid),null);
  }
});
