import assert from 'node:assert/strict';
import test from 'node:test';
import {confirmsFixedGroupSave,readFixedGroupState} from '../lib/fixedGroupSettingResponse.ts';

const value=(fixed,rest={})=>({ok:true,group:{id:'grupo',is_fixed:fixed,isarchived:false},canEditFixed:true,...rest});

test('successful patches match the current group and the exact requested boolean',()=>{
  assert.equal(confirmsFixedGroupSave(value(false),'GRUPO',false),true);
  assert.equal(confirmsFixedGroupSave(value(true),'outro',true),false);
  assert.equal(confirmsFixedGroupSave(value('true'),'grupo',true),false);
  assert.equal(confirmsFixedGroupSave(value(false),'grupo',true),false);
});
test('uncertain writes recover only from a matching, editable and open group',()=>{
  assert.deepEqual(readFixedGroupState(200,value(false),'grupo'),{kind:'ready',fixed:false});
  assert.deepEqual(readFixedGroupState(200,value(true),'outro'),{kind:'unconfirmed'});
  assert.deepEqual(readFixedGroupState(200,value(true,{group:{id:'grupo',is_fixed:true}}),'grupo'),{kind:'unconfirmed'});
  assert.deepEqual(readFixedGroupState(200,value(true,{canEditFixed:false}),'grupo'),{kind:'denied'});
  assert.deepEqual(readFixedGroupState(200,value(true,{group:{id:'grupo',isarchived:true,is_fixed:true}}),'grupo'),{kind:'denied'});
});
test('failed reads distinguish missing session and denial from temporary uncertainty',()=>{
  for(const [status,kind] of [[401,'session'],[403,'denied'],[404,'denied'],[503,'unconfirmed']])
    assert.deepEqual(readFixedGroupState(status,value(true),'grupo'),{kind});
});
