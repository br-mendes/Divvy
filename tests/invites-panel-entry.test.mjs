import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const panel=readFileSync(new URL('../components/groups/InvitesPanel.tsx', import.meta.url), 'utf8');

test('invite state is scoped to one group; closing the modal restores focus to the opener',()=>{
  assert.match(panel,/<GroupInvites key=\{props\.divvyId\}/);
  assert.match(panel,/<InviteModal divvyId=\{divvyId\} divvyName=\{groupName\} isOpen onClose=\{closeInvite\}/);
  assert.match(panel,/opener\.current\?\.isConnected\) opener\.current\.focus\(\)/);
});

test('entry identifies the group and discloses validity and sharing without exposing a link',()=>{
  assert.match(panel,/\{groupName\}<\/strong>/);
  assert.match(panel,/não envia e-mail/);
  assert.match(panel,/<details[\s\S]*<summary[\s\S]*sete dias/);
  assert.match(panel,/e-mail confirmado/);
  assert.match(panel,/substitui o link anterior/);
  assert.doesNotMatch(panel,/fetch\(/);
});

test('companion text copies only generic instructions and falls back to selection',()=>{
  assert.match(panel,/copyInviteLink\(instructions, navigator\.clipboard\)/);
  assert.match(panel,/template\.current\?\.select\(\)/);
  const message=panel.match(/const instructions = '([^']+)'/)[1];
  assert.doesNotMatch(message,/https?:|@|\$\{/);
});
