import assert from 'node:assert/strict';
import test from 'node:test';
import { matchesRecordedDecision } from '../lib/requestDecision.ts';

test('só afirma o status final quando a consulta retorna o ID e a decisão exatamente uma vez', () => {
 const approved={id:'target',status:'approved'};
 assert.equal(matchesRecordedDecision([approved],'target','approved'),true);
 for (const rows of [null,[],[null],[approved,approved],[{id:'target',status:'pending'}],[{...approved,id:'other'}]]) {
  assert.equal(matchesRecordedDecision(rows,'target','approved'),false);
 }
 assert.equal(matchesRecordedDecision([approved],'target','rejected'),false);
});
