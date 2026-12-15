import assert from 'node:assert/strict';
import test from 'node:test';
import {parseMonthlyObligations,coversAllActiveGroups,formatDebtCents} from '../lib/dashboardMonthlyObligations.ts';
import { registerHooks } from 'node:module';
const hook=registerHooks({resolve(s,c,n){return s.startsWith('./')&&!s.endsWith('.ts')?n(s+'.ts',c):n(s,c);}});
const {recurrenceProjection,fixedGroupType}=await import('../lib/recurrenceProjection.ts');
const {confirmedGroupClosure,archiveFailure}=await import('../lib/groupClosure.ts');
hook.deregister();
const group={id:'g',name:'Grupo',bookedDebtCents:5975,projectedRecurrenceCents:500};
test('monthly summary retains exact cents, active scope and unavailable state',()=>{
  const value=parseMonthlyObligations({ok:true,month:'2026-12',groups:[group]});
  assert.equal(value.total,6475);
  assert.equal(coversAllActiveGroups(value.groups,['g']),true);
  assert.equal(coversAllActiveGroups(value.groups,['g','other']),false);
  assert.equal(coversAllActiveGroups([group,group],['g','other']),false);
  assert.equal(parseMonthlyObligations({ok:true,month:'2026-13',groups:[group]}).kind,'unavailable');
  assert.equal(parseMonthlyObligations({ok:true,month:'2026-12',groups:[{...group,bookedDebtCents:null}]}).kind,'unavailable');
  assert.match(formatDebtCents(Number.MAX_SAFE_INTEGER),/,91$/);
});
test('closure requires exact group receipt; invalid data and busy state cannot become success',()=>{
  assert.equal(confirmedGroupClosure({id:'g',isarchived:true},'g'),true);
  assert.equal(confirmedGroupClosure({id:'other',isarchived:true},'g'),false);
  assert.equal(confirmedGroupClosure({id:'g',isarchived:false},'g'),false);
  assert.equal(confirmedGroupClosure(null,'g'),false);
  for(const code of ['PDC01','55P03','55000'])assert.equal(archiveFailure(code).status,409);
});
test('forecast validates cents, month and duplicate members and filters eligible group types',()=>{
  const member_id='00000000-0000-0000-0000-000000000001',row={month:'2026-12',member_id,amount_cents:'501'};
  assert.deepEqual(recurrenceProjection([row]),[{month:'2026-12',memberId:member_id,cents:501}]);
  assert.equal(recurrenceProjection([row,row]),null);
  assert.equal(recurrenceProjection([{...row,amount_cents:-1}]),null);
  assert.equal(recurrenceProjection([{...row,month:'2026-13'}]),null);
  assert.equal(fixedGroupType('roommate'),true);assert.equal(fixedGroupType('couple'),true);
  assert.equal(fixedGroupType('trip'),false);
});
