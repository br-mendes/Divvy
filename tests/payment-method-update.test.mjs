import assert from 'node:assert/strict';
import test from 'node:test';
import { updatePaymentMethod, PAYMENT_METHOD_SUMMARY, listPaymentMethods, readPaymentMethodForEdit, createPaymentMethod } from '../lib/paymentMethods.ts';

for (const patch of [
  {type:'pix',pix_key:'synthetic@example.test',pix_key_type:'email',bank_id:null},
  {type:'bank_account',bank_id:'000',agency:'fictional',account_number:'fictional',pix_key:null},
]) {
  test('edita método sintético '+patch.type+' sem timestamp inexistente',async()=>{
    const calls=[];
    const reply={data:{id:'method'},error:null};
    const q={
      from(...args){calls.push(['from',...args]);return q;},
      update(p){assert.equal('updated_at' in p,false);calls.push(['update',p]);return q;},
      eq(...args){calls.push(['eq',...args]);return q;},
      select(columns){calls.push(['select',columns]);return q;},
      single(){return Promise.resolve(reply);},
    };
    assert.deepEqual(await updatePaymentMethod(q,'method','owner',patch),reply);
    assert.deepEqual(calls,[['from','payment_methods'],['update',patch],['eq','id','method'],['eq','user_id','owner'],['select',PAYMENT_METHOD_SUMMARY]]);
  });
}

test('a lista e a confirmação de criação não retornam valores financeiros',async()=>{
  const calls=[];
  const q={};
  for (const m of ['from','select','eq','single','order','insert']) q[m]=(...args)=>{calls.push([m,...args]);return q;};
  await listPaymentMethods(q,'owner');
  await createPaymentMethod(q,{user_id:'owner',type:'pix'});
  const projections=calls.filter(row=>row[0]==='select').map(row=>row[1]);
  assert.deepEqual(projections,[PAYMENT_METHOD_SUMMARY,PAYMENT_METHOD_SUMMARY]);
  for(const key of ['pix_key','account_number','agency','account_digit','account_holder_name','account_holder_document','*']) {
    assert.equal(PAYMENT_METHOD_SUMMARY.split(',').includes(key),false);
  }
  assert.deepEqual(calls[2],['eq','user_id','owner']);
});
test('detalhes só são consultados para editar um método específico do dono',async()=>{
  const calls=[];
  const q={};
  for (const m of ['from','select','eq','single']) q[m]=(...args)=>{calls.push([m,...args]);return q;};
  await readPaymentMethodForEdit(q,'method','owner');
  assert.ok(calls[1][1].split(',').includes('pix_key'));
  assert.deepEqual(calls.slice(2),[['eq','id','method'],['eq','user_id','owner'],['single']]);
});
