import assert from 'node:assert/strict';
import test from 'node:test';
import { updatePaymentMethod } from '../lib/paymentMethods.ts';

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
      select(){calls.push(['select']);return q;},
      single(){return Promise.resolve(reply);},
    };
    assert.deepEqual(await updatePaymentMethod(q,'method','owner',patch),reply);
    assert.deepEqual(calls,[['from','payment_methods'],['update',patch],['eq','id','method'],['eq','user_id','owner'],['select']]);
  });
}
