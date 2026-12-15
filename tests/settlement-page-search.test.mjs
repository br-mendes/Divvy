import assert from 'node:assert/strict';
import test from 'node:test';
import { searchSettlementPage } from '../lib/settlementPageSearch.ts';

const pending='Júlia Você 12/12/2026 Aguardando confirmação';
const paid='João Você 13/12/2026 Confirmado';
const older='Maria João 05/11/2026 Recusado';
const page=[pending,paid];
const search=(rows,query)=>searchSettlementPage(rows,query,text=>text);
test('combines accent-insensitive participant, date and status terms within one row',()=>{
  assert.deepEqual(search(page,'JULIA 12/12/2026 CONFIRMACAO'),[pending]);
  assert.deepEqual(search(page,'joao aguardando'),[]);
});
test('does not search other pages or reorder the visible page',()=>{
  assert.deepEqual(search(page,'maria'),[]);
  assert.deepEqual(search([older],'maria'),[older]);
  assert.equal(search(page,'   '),page);
  assert.deepEqual(search(page,'voce'),page);
});
