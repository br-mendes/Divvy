import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import test from 'node:test';
const h=registerHooks({resolve(s,c,n){return s.startsWith('./')&&!s.endsWith('.ts')?n(s+'.ts',c):n(s,c);}});
const {prepareSettlementReport,confirmedSettlementReport}=await import('../lib/settlementReport.ts');
h.deregister();
const me='00000000-0000-0000-0000-000000000001', recipient='00000000-0000-0000-0000-000000000002';
const paidOn='2026-12-15', values={recipient,paidOn,amount:'R$ 1.234,56'};
test('registra exatamente os centavos e normaliza o mesmo valor para reaproveitar a tentativa',()=>{
 const expected={recipient,paidOn,amount:'1234.56',amountCents:123456};
 for (const amount of [values.amount,'1234,56','1234.56'])assert.deepEqual(prepareSettlementReport({...values,amount},paidOn,me),expected);
 for (const invalid of [{...values,recipient:me},{...values,amount:'1.234'},{...values,amount:'10000000000'},{...values,paidOn:'2026-12-16'}]) {
  assert.equal(prepareSettlementReport(invalid,paidOn,me),null);
 }
});
test('não confirma registro de outro remetente, destinatário, valor ou data',()=>{
 const expected=prepareSettlementReport(values,paidOn,me);
 const receipt={id:me,status:'pending',from_user_id:me,to_user_id:recipient,amount_cents:123456,paid_on:paidOn};
 assert.equal(confirmedSettlementReport({record:receipt},expected,me).status,'pending');
 for (const update of [{from_user_id:recipient},{to_user_id:me},{amount_cents:12345},{paid_on:'2026-12-14'}]) {
  assert.equal(confirmedSettlementReport({record:{...receipt,...update}},expected,me),null);
 }
});
