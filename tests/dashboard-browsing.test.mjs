import assert from 'node:assert/strict';
import test from 'node:test';
import {registerHooks} from 'node:module';
const hook=registerHooks({resolve(s,c,n){return s.startsWith('./')&&!s.endsWith('.ts')?n(s+'.ts',c):n(s,c);}});
const {dashboardTypeOptions,filterDashboardType,dashboardGroupPath,DASHBOARD_GROUP_LIMIT}=await import('../lib/dashboardBrowsing.ts');
const {searchGroups}=await import('../lib/groupSearch.ts');
hook.deregister();

test('type filter composes with text and keeps groups whose type is unknown discoverable',()=>{
  const rows=[{name:'República',type:'home'},{name:'Réveillon',type:'trip'},{name:'Réplica',type:'new'}];
  assert.deepEqual(dashboardTypeOptions(rows).map(x=>x.label),['Casa','Outros tipos','Viagem']);
  assert.deepEqual(filterDashboardType(searchGroups(rows,'repu'),'home'),[rows[0]]);
  assert.deepEqual(filterDashboardType(rows,'other'),[rows[2]]);
  assert.equal(filterDashboardType(rows,''),rows);
});
test('shortcuts stay in the linked group and the dashboard batch is bounded',()=>{
  assert.equal(dashboardGroupPath('a/b','expenses'),'/groups/a%2Fb?tab=expenses');
  assert.equal(dashboardGroupPath('g','balances'),'/groups/g?tab=balances');
  assert.equal(DASHBOARD_GROUP_LIMIT,8);
});
