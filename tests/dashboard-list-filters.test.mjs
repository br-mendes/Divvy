import assert from 'node:assert/strict';
import test from 'node:test';
import { registerHooks } from 'node:module';
const hook=registerHooks({resolve:(s,c,n)=>n(s.startsWith('./')&&!s.endsWith('.ts')?s+'.ts':s,c)});
const { dashboardVisibleGroups } = await import('../lib/dashboardBrowsing.ts');
hook.deregister();

const rows=[
  {id:'1',name:'República',description:'Água',type:'residential',isarchived:false},
  {id:'2',name:'Arquivo',description:'Água no mês',type:'trip',isarchived:true},
  {id:'3',name:'Passeio',description:'Outubro',type:'trip',isarchived:false}
];

test('dashboard combines situation, type and accent-insensitive search without modifying original totals',()=>{
  assert.deepEqual(dashboardVisibleGroups(rows,'agua','', 'archived').map(row=>row.id), ['2']);
  assert.deepEqual(dashboardVisibleGroups(rows,'agua','', 'active').map(row=>row.id), ['1']);
  assert.deepEqual(dashboardVisibleGroups(rows,'agua','trip','active'), []);
  assert.deepEqual(dashboardVisibleGroups(rows,'','', 'all').map(row=>row.id), ['1','2','3']);
  assert.equal(rows.length,3);
});
