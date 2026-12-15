import assert from 'node:assert/strict';
import test from 'node:test';
import {registerHooks} from 'node:module';
const hook=registerHooks({resolve(s,c,n){return s.startsWith('./')&&!s.endsWith('.ts')?n(s+'.ts',c):n(s,c);}});
const {periodHistoryHttpFailure,verifiedPeriodHistory}=await import('../lib/periodHistoryRead.ts');
hook.deregister();

const group='10000000-0000-0000-0000-000000000010';
const other='10000000-0000-0000-0000-000000000020';
const row={id:'10000000-0000-0000-0000-000000000001',divvyid:group,status:'closed',period_from:'2026-12-01',period_to:'2026-12-10'};
const envelope = (periods) => ({ok:true,divvyId:group,periods});
test('distinguishes an empty confirmed history from missing access or feature',()=>{
 assert.deepEqual(verifiedPeriodHistory(envelope([]),group),{kind:'ready',rows:[]});
 assert.equal(verifiedPeriodHistory({...envelope([]),note:'No periods table found.'},group).kind,'unavailable');
 for (const [status,kind] of [[401,'session'],[403,'forbidden'],[404,'unavailable'],[503,'error']])
   assert.equal(periodHistoryHttpFailure(status).kind,kind);
});
test('requires the matching scope and a complete, valid set of period rows before enabling writes',()=>{
 assert.equal(verifiedPeriodHistory(envelope([row]),group).kind,'ready');
 assert.equal(verifiedPeriodHistory(envelope([{...row,divvyid:undefined,divvy_id:group}]),group).kind,'ready');
 const malformed = [null,{...row,divvyid:other},{...row,divvy_id:other},{...row,status:'unknown'},
  {...row,period_from:'2026-02-30'},{...row,period_to:'2026-11-30'},{...row,id:'unknown'}];
 for (const badRow of malformed) assert.equal(verifiedPeriodHistory(envelope([row,badRow]),group).kind,'invalid');
 assert.equal(verifiedPeriodHistory(envelope([row,row]),group).kind,'invalid');
 assert.equal(verifiedPeriodHistory(envelope([row,{...row,id:other}]),group).kind,'invalid');
 assert.equal(verifiedPeriodHistory({...envelope([row]),divvyId:other},group).kind,'invalid');
 assert.equal(verifiedPeriodHistory({...envelope([row]),ok:false},group).kind,'invalid');
});
