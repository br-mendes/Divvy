import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { applyConfirmedPayments } from '../lib/confirmedPayments.ts';
const hook=registerHooks({resolve(specifier,context,next){return specifier.startsWith('./')&&!specifier.endsWith('.ts')?next(specifier+'.ts',context):next(specifier,context);}});
const {prepareSettlementReport,confirmedSettlementReport}=await import('../lib/settlementReport.ts');
hook.deregister();
const payer='00000000-0000-0000-0000-000000000001';
const recipient='00000000-0000-0000-0000-000000000002';
const receiptId='00000000-0000-0000-0000-000000000003';
const today='2026-12-15';
const balances=[{userId:payer,balanceCents:-10000},{userId:recipient,balanceCents:10000}];
test('registra e confirma somente o valor realmente pago na parcela',()=>{
 const expected=prepareSettlementReport({recipient,amount:'40,25',paidOn:today},today,payer);
 assert.deepEqual(expected,{recipient,amount:'40.25',amountCents:4025,paidOn:today});
 const receipt={id:receiptId,status:'pending',from_user_id:payer,to_user_id:recipient,amount_cents:4025,paid_on:today};
 assert.equal(confirmedSettlementReport({record:receipt},expected,payer).status,'pending');
 assert.equal(confirmedSettlementReport({record:{...receipt,amount_cents:10000}},expected,payer),null);
 assert.deepEqual(applyConfirmedPayments(balances,[]).map(row=>row.balanceCents),[-10000,10000]);
 assert.deepEqual(applyConfirmedPayments(balances,[receipt]).map(row=>row.balanceCents),[-5975,5975]);
});
test('considera parcelas confirmadas separadamente sem arredondar centavos',()=>{
 const payment=(amount_cents)=>({from_user_id:payer,to_user_id:recipient,amount_cents});
 assert.deepEqual(applyConfirmedPayments(balances,[payment(4025),payment(5975)]).map(row=>row.balanceCents),[0,0]);
});
