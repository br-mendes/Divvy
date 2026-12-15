import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {orderRequestHistory} from '../lib/requestHistoryPresentation.ts';
import {inviteShareMessage} from '../lib/invitePresentation.ts';

const file = (name) => readFileSync(new URL('../' + name, import.meta.url), 'utf8');

test('order both ways, place invalid dates last and never mutate caller', () => {
  const rows = [{createdat:'invalid'}, {createdat:'2026-02-20'}, {createdat:'2026-01-19'}];
  assert.deepEqual(orderRequestHistory(rows,'oldest'), [rows[2],rows[1],rows[0]]);
  assert.deepEqual(orderRequestHistory(rows,'newest'), [rows[1],rows[2],rows[0]]);
  assert.equal(rows[0].createdat,'invalid');
});

test('request restoration resets status, order and search; Escape safely cancels either review', () => {
  const general = file('components/groups/RequestsPanel.tsx');
  const removals = file('components/groups/RemovalRequestsPanel.tsx');
  assert.match(general,/setQuery\(''\); setFilter\(\{groupId: divvyId, status: 'all'\}\); setOrder\('newest'\); searchInput.current\?\.focus/);
  for (const source of [general,removals]) assert.match(source,/event.key === 'Escape'.*event.preventDefault\(\); cancelReview\(\)/);
});

test('removal recheck is independent of pending list errors and never sends a second decision', () => {
  const panel = file('components/groups/RemovalRequestsPanel.tsx');
  const verify = panel.slice(panel.indexOf('async function recheckHistory'),panel.indexOf('async function decide'));
  assert.doesNotMatch(verify,/POST|state.kind !== 'ready'/);
  assert.match(verify,/!canCheckHistory/);
  assert.match(panel,/const canCheckHistory = state.kind === 'ready' \|\| state.kind === 'error'/);
  assert.match(verify,/recordedFinalRequestStatus/);
  assert.match(verify,/item.status !== item.expected/);
  assert.match(verify,/remaining.delete\(id\)/);
  assert.match(panel,/draft\?\.id !== requestId \|\| draft.decision !== decision/);
});

test('invite message includes group and link, and next invite clears old sharing state before reviewing', () => {
  const link = 'https://divvy.example.test/invite/synthetic';
  const text = inviteShareMessage('República Azul',link);
  assert.equal(text.includes(link),true);
  assert.match(text,/República Azul/);
  assert.match(text,/conta de e-mail confirmada/);
  const ui = file('components/invite/InviteModal.tsx');
  const reset = ui.slice(ui.indexOf('function startAnotherInvite'),ui.indexOf('function handleClose'));
  for(const state of ['Email','ReviewEmail','InviteLink','QrCodeUrl','ShareHint']) assert.ok(reset.includes("set"+state+"('')"));
  assert.match(ui,/shareText.current\?\.select\(\)/);
  assert.match(ui,/resultRevision.current !== revision/);
});

test('roster uses exact viewer check and only copies displayed email with fallback feedback', () => {
  const ui = file('components/groups/MembersPanel.tsx');
  assert.match(ui,/!onlySelf \|\| isMemberSelf\(member.userid, viewerId\)/);
  assert.match(ui,/setOnlySelf\(false\)/);
  assert.match(ui,/m\.email\?\.trim\(\) && <MemberEmailCopy/);
  assert.match(ui,/await copyInviteLink\(email,\s*navigator\.clipboard\)/);
  assert.match(ui,/Copie este e-mail manualmente/);
});
