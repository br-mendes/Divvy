import assert from 'node:assert/strict';
import test from 'node:test';
import { deletePaymentMethod } from '../lib/paymentMethods.ts';

for (const [name, result] of [
  ['remoção confirmada', {data:{id:'fake-method',user_id:'fake-owner'},error:null}],
  ['método já ausente ou invisível', {data:null,error:null}],
  ['erro de banco', {data:null,error:{code:'23503'}}],
]) {
  test('remoção de método: '+name, async()=>{
    const calls=[];
    const q={};
    for (const m of ['from','delete','eq','select']) q[m]=(...args)=>{calls.push([m,...args]);return q;};
    q.maybeSingle=async()=>result;
    assert.deepEqual(await deletePaymentMethod(q,'fake-method','fake-owner'),result);
    assert.deepEqual(calls,[['from','payment_methods'],['delete'],['eq','id','fake-method'],['eq','user_id','fake-owner'],['select','id,user_id']]);
  });
}
