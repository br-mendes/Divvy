import assert from 'node:assert/strict';
import test from 'node:test';
import { balancesPayload, financialActionsBlocked, settlementReceipt } from '../lib/financialPanelState.ts';

test('leitura pendente ou com erro mantém ações bloqueadas até atualização', () => {
  const ready = { archived:false, busy:false, loading:false, loadError:'' };
  assert.equal(financialActionsBlocked(ready), false);
  assert.equal(financialActionsBlocked({ ...ready, busy:true }), true);
  assert.equal(financialActionsBlocked({ ...ready, loading:true }), true);
  assert.equal(financialActionsBlocked({ ...ready, loadError:'Não foi possível atualizar' }), true);
  assert.equal(financialActionsBlocked({ ...ready, archived:true }), true);
  assert.equal(financialActionsBlocked(ready), false);
});

test('um acerto só é confirmado quando a resposta corresponde ao registro e à decisão', () => {
  const receipt = {id:'registro-sintético',status:'confirmed'};
  assert.deepEqual(settlementReceipt({record:receipt},receipt),receipt);
  assert.deepEqual(settlementReceipt({record:receipt}),receipt);
  for(const body of [null,{ok:true},{record:null},{record:{id:receipt.id,status:'pending'}},{record:{id:'outro',status:'confirmed'}}]) {
    assert.equal(settlementReceipt(body,receipt),null);
  }
});

test('saldos distinguem uma lista vazia válida de resposta incompleta ou de erro', () => {
  const empty = { member_balances:[] };
  assert.equal(balancesPayload(empty),empty);
  assert.equal(balancesPayload({ok:true,data:empty}),empty);
  for(const body of [null,[],{}, {member_balances:null},{ok:false,data:empty}]) {
    assert.equal(balancesPayload(body),null);
  }
});
