import assert from 'node:assert/strict';
import test from 'node:test';
import {recurringView} from '../lib/recurringScheduleFilter.ts';
test('separa recorrências que já podem ser lançadas, futuras e pausadas',()=>{
 const rows=[{id:1,active:true,next_on:'2026-12-14'},{id:2,active:true,next_on:'2026-12-15'},
  {id:3,active:true,next_on:'2026-12-16'},{id:4,active:false,next_on:'2026-12-01'}];
 assert.equal(recurringView(rows,'all','2026-12-15'),rows);
 for(const [view,ids] of [['due',[1,2]],['upcoming',[3]],['paused',[4]]]) {
  assert.deepEqual(recurringView(rows,view,'2026-12-15').map(x=>x.id),ids);
 }
});
