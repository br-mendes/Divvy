import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {recordedFinalRequestStatus,matchesRecordedDecision} from '../lib/requestDecision.ts';
import {matchesRequestSearch,filterRequestHistory} from '../lib/requestHistoryPresentation.ts';

test('search folds accents and composes terms across participant and reason fields',()=>{
  assert.equal(matchesRequestSearch('  bía rateio ', ['Bia@example.test', 'Ajuste de rateio']),true);
  assert.equal(matchesRequestSearch('bia ausente', ['Bia@example.test', 'Ajuste de rateio']),false);
  assert.equal(matchesRequestSearch('', [null]),true);
  const rows=[{status:'pending',reason:'Cobrança'},{status:'rejected',reason:'Cobrança'}];
  assert.deepEqual(filterRequestHistory(rows,'pending').filter(row=>matchesRequestSearch('cobranca',[row.reason])),[rows[0]]);
});

test('decision review needs explicit submission and later rechecks never submit another write',()=>{
  const ui=readFileSync(new URL('../components/groups/RequestsPanel.tsx',import.meta.url),'utf8');
  assert.doesNotMatch(ui,/window\.confirm/);
  assert.match(ui,/form aria-labelledby=\{reviewId\}/);
  assert.match(ui,/tabIndex=\{-1\}/);
  const verify=ui.slice(ui.indexOf('async function recheckDecisions'),ui.indexOf('function cancelReview'));
  assert.match(verify,/checkRecordedHistory\(\)/);
  assert.match(verify,/recordedFinalRequestStatus/);
  assert.match(verify,/item.status !== item.expected/);
  assert.match(verify,/setVerified/);
  assert.match(ui,/verified.has\(id\)/);
  assert.doesNotMatch(verify,/POST|\/approve|\/reject/);
  assert.match(ui,/new Map\(previous\)\.set\(id, decision\)/);
});

test('an opposite outcome or cancellation is final but never confirms the attempt',()=>{
  for (const status of ['approved','rejected','cancelled']) {
    assert.equal(recordedFinalRequestStatus([{id:'one',status}],'one'),status);
    assert.equal(matchesRecordedDecision([{id:'one',status}],'one','approved'),status==='approved');
  }
  for (const rows of [[],[{id:'other',status:'approved'}],[{id:'one',status:'pending'}],[{id:'one',status:'other'}],[{id:'one',status:'approved'},{id:'one',status:'rejected'}]]) {
    assert.equal(recordedFinalRequestStatus(rows,'one'),null);
  }
});
