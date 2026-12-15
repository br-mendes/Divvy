import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
const source=component=>readFileSync(new URL('../components/groups/'+component+'.tsx',import.meta.url),'utf8');
test('proposal uses exact suggested total and participant filter without shortening copy',()=>{
  const s=source('SettlementProposal');
  assert.match(s,/BigInt\(t.amountCents\)/);
  assert.match(s,/settlementClipboardText\(period,disclaimer,lines\)/);
  assert.match(s,/visible.map\(\(\{transfer:t,line\}\)/);
  assert.match(s,/Conferir pagamentos pendentes/);
});
test('group browsing combines status, search, type, and order before pagination',()=>{
 const s=source('GroupsListClient');
 assert.match(s,/filterDashboardType\(searchGroups\(filterGroupStatus\(groups,status\),query\)/);
 assert.match(s,/paginateGroups\(visible, requestedPage\)/);
 assert.match(s,/Ir para a página/);
});
