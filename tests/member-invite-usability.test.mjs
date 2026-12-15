import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const src = name => readFileSync(new URL('../components/groups/'+name+'.tsx',import.meta.url),'utf8');
test('member email fallback stays in the affected card and selects the exact address',()=>{
  const ui=src('MembersPanel');
  assert.match(ui,/MemberEmailCopy key=\{m.email.trim\(\)\} email=\{m.email.trim\(\)\}/);
  assert.match(ui,/manual\.current\?\.select\(\)/);
  assert.match(ui,/readOnly value=\{email\}/);
});
test('canceling removal discards private notes and uncertainty offers the current group requests link',()=>{
  const ui=src('MembersPanel');
  assert.match(ui,/onClose=\{\(\)=>\{[\s\S]*setTarget\(null\);\s*setReason\(''\);\s*opener\.current\?\.focus\(\)/);
  assert.match(ui,/encodeURIComponent\(divvyId\)\+'\?tab=requests'/);
});
test('invite companion copy is gated and its feedback is limited to expanded help',()=>{
  const ui=src('InvitesPanel');
  assert.match(ui,/if\(copyGate\.current\) return/);
  assert.match(ui,/if\(!event.currentTarget.open\) setCopyStatus\(''\)/);
  assert.match(ui,/disabled=\{copying\}/);
});
