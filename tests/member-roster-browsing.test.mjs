import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
const ui=readFileSync(new URL('../components/groups/MembersPanel.tsx',import.meta.url),'utf8');
test('roster combines contact availability with the existing search and treats whitespace as missing',()=>{
  assert.match(ui,/contactMatches\(member.email\) && terms.every/);
  assert.match(ui,/Boolean\(email\?\.trim\(\)\) : !email\?\.trim\(\)/);
});
test('reset clears search, role, contact and sort, then returns focus',()=>{
  const reset=ui.slice(ui.indexOf('function resetFilters'),ui.indexOf('const gate'));
  for(const step of ["value:''", "value:'all'", "setContact('all')","setOrder('default')","searchInput.current?.focus()"]) assert.ok(reset.includes(step));
});
test('sign-in recovery preserves the internal roster destination without treating lack of access as expiry',()=>{
  assert.match(ui,/state.kind === 'signed-out'[\s\S]*encodeURIComponent\(divvyId\)\+'\?tab=members'/);
  assert.match(ui,/state.kind === 'unavailable'[\s\S]*não está disponível para esta conta/);
});
