import test from 'node:test';
import assert from 'node:assert/strict';
import {groupPickerFilter,groupPickerGroups} from '../lib/groupPickerChoices.ts';

const rows=[{id:'a',isarchived:false},{id:'b',isarchived:true},{id:'c',isarchived:null},{id:'d'}];

test('create allows only known active groups regardless of filter state',()=>{
  for(const filter of ['all','active','archived']) {
    const result=groupPickerGroups(rows,true,filter);
    assert.deepEqual(result.eligible,[rows[0]]);
    assert.equal(result.activeCount,1);
    assert.equal(result.archivedCount,1);
  }
});

test('consultation preserves unknown groups in all without representing them as active',()=>{
  assert.equal(groupPickerFilter('unsupported'),'all');
  assert.equal(groupPickerGroups(rows,false,'all').eligible,rows);
  assert.deepEqual(groupPickerGroups(rows,false,'active').eligible,[rows[0]]);
  assert.deepEqual(groupPickerGroups(rows,false,'archived').eligible,[rows[1]]);
});
