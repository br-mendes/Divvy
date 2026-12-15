import assert from 'node:assert/strict';
import test from 'node:test';
import { sameReportForReview, pendingPaymentMessage } from '../lib/settlementPaymentPresentation.ts';

const payment = {recipient:'B',amount:'40.25',amountCents:4025,paidOn:'2026-12-15'};

test('só permite enviar a pessoa, os centavos e a data que o pagador revisou',()=>{
  assert.equal(sameReportForReview(payment,{...payment}),true);
  for(const change of [{recipient:'C'},{amountCents:4026},{paidOn:'2026-12-14'}]){
    assert.equal(sameReportForReview(payment,{...payment,...change}),false);
  }
  assert.equal(sameReportForReview(payment,null),false);
});

test('identifica de quem o pagamento pendente espera confirmação sem prometer baixa',()=>{
  assert.match(pendingPaymentMessage('A','B','A','Bia'),/Aguardando a confirmação de Bia/);
  assert.match(pendingPaymentMessage('A','B','B','Você'),/Só você pode confirmar/);
  assert.match(pendingPaymentMessage('A','B','C','Bia'),/Só Bia pode confirmar/);
  for(const viewer of ['A','B','C']) {
    assert.match(pendingPaymentMessage('A','B',viewer,'Bia'),/O saldo ainda não foi ajustado/);
  }
});
