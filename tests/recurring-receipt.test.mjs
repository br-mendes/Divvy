import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import test from 'node:test';
const hook=registerHooks({resolve(s,c,n){return s.startsWith('./')&&!s.endsWith('.ts')?n(s+'.ts',c):n(s,c);}});
const {recurringReceipt}=await import('../lib/recurringReceipt.ts');
hook.deregister();
const id='00000000-0000-0000-0000-000000000001', group='00000000-0000-0000-0000-000000000002', due='2026-12-15';
const schedule={id,active:true,next_on:due,description:'Água',amount_cents:105,category:'utilities',participant_ids:[id],every:1,frequency:'monthly'};
test('criação confirma o valor, os participantes e a data efetivamente devolvidos',()=>{
 const action={type:'create',description:'Água',amountCents:105,startOn:due,every:1,frequency:'monthly',category:'utilities',participants:[id]};
 assert.equal(recurringReceipt(201,{schedule},action).kind,'confirmed');
 assert.equal(recurringReceipt(201,{schedule:{...schedule,amount_cents:15}},action).kind,'uncertain');
 assert.equal(recurringReceipt(200,{schedule},action).kind,'uncertain');
});
test('pausa e lançamento só confirmam o registro esperado',()=>{
 const action={type:'toggle',id,active:false};
 assert.equal(recurringReceipt(200,{schedule:{...schedule,active:false}},action).kind,'confirmed');
 assert.equal(recurringReceipt(200,{schedule},action).kind,'uncertain');
 const generate={type:'generate',group,due};
 assert.equal(recurringReceipt(201,{expense:{id,divvyid:group,date:due}},generate).kind,'confirmed');
 assert.equal(recurringReceipt(201,{expense:{id,divvyid:id,date:due}},generate).kind,'uncertain');
 assert.equal(recurringReceipt(409,{ok:false,message:'Já lançado'},generate).kind,'rejected');
 assert.equal(recurringReceipt(503,{ok:false},generate).kind,'uncertain');
});
