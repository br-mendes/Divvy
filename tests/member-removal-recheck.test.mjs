import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
const ui=readFileSync(new URL('../components/groups/MembersPanel.tsx',import.meta.url),'utf8');
test('unconfirmed removals are locked and can only be rechecked through the scoped roster',()=>{
  assert.match(ui,/uncertain.has\(target.id\)/);
  const helper=ui.slice(ui.indexOf('async function recheckRemovals'),ui.indexOf('async function removeMember'));
  assert.match(helper,/readVerifiedMemberIds\(response,divvyId\)/);
  assert.doesNotMatch(helper,/POST|members\/remove|\.clone\(/);
  assert.match(helper,/filter\(id => !absent.includes\(id\)\)/);
});
test('after a submitted decision the private draft reason is cleared',()=>{
  assert.match(ui,/finally \{\s*setTarget\(null\);\s*setReason\(''\)/);
});
