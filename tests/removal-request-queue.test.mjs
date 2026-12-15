import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { removalPartyLabel, removalRequestQueue } from '../lib/removalRequestQueue.ts';

test('removal triage combines emails and reason without accents, orders dates and keeps missing dates last', () => {
  const a={createdat:'2026-12-16', targetuseremail:'Bia@example.test', reason:'Cobrança'};
  const b={createdat:'2026-11-16', requestedbyemail:'Bia@example.test', reason:'Cobrança'};
  const c={createdat:'invalid', targetuseremail:'Ana@example.test', reason:null};
  const rows=Object.freeze([a,c,b]);
  assert.deepEqual(removalRequestQueue(rows,'bia cobranca','oldest'),[b,a]);
  assert.deepEqual(removalRequestQueue(rows,'','newest'),[a,b,c]);
  assert.deepEqual(rows,[a,c,b]);
  assert.equal(removalPartyLabel(' '),'E-mail não disponível');
});

test('dedicated panel confines writes to an explicit decision and rechecks exact receipts via read only',()=>{
  const source=readFileSync(new URL('../components/groups/RemovalRequestsPanel.tsx',import.meta.url),'utf8');
  const verify=source.slice(source.indexOf('async function recheckHistory'),source.indexOf('async function decide'));
  assert.match(verify,/checkHistory\(\)/);
  assert.match(verify,/recordedFinalRequestStatus/);
  assert.doesNotMatch(verify,/POST/);
  assert.match(source,/confirmed.has\(requestId\)/);
  assert.match(source,/if \(state.kind === 'forbidden'\)/);
  assert.match(source,/onClick=\{cancelReview\}/);
});
