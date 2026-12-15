import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareSplits } from '../lib/splits.ts';
import { sanitizeNextPath } from '../lib/getURL.ts';

test('divisão igual preserva centavos e distribui sobras', () => {
  for (const total of [0,1,2,3,10,99,100,999999]) {
    for (let n=1; n<=50; n++) {
      const userIds = Array.from({length:n},(_,i)=>String(i));
      const amounts = prepareSplits(total,{mode:'equal',userIds}).map(x=>x.amount_cents);
      assert.equal(amounts.reduce((a,b)=>a+b,0),total);
      assert.ok(Math.max(...amounts)-Math.min(...amounts)<=1);
    }
  }
});
test('aceita os dois formatos de centavos',()=>{
  assert.equal(prepareSplits(42,{splits:[{userid:'a',amountCents:40},{userid:'b',amount_cents:2}]}).length,2);
});
test('rejeita entradas inconsistentes',()=>{
  for (const body of [null, {}, {splits:[null]}, {mode:'equal',userIds:['a','A']},
    {mode:'equal',userIds:['']}, ...[1.5,-1,2,'3',null,NaN].map(amountCents=>({splits:[{userid:'a',amountCents}]}))])
    assert.equal(prepareSplits(3,body),null);
  assert.equal(prepareSplits(3,{splits:[{userid:'a',amountCents:1.5},{userid:'b',amountCents:1.5}]}),null);
});
test('preserva links internos com parâmetros',()=>{
  const path='/groups/abc?tab=pagamentos#hoje';
  assert.equal(sanitizeNextPath(path),path);
});
test('usa Meus grupos como destino padrão',()=>{
  for (const path of [null,'','https://example.org','//example.org','/\\example.org','/x/..//example.org'])
    assert.equal(sanitizeNextPath(path),'/groups');
});

import { hundredths, byPercentage } from '../lib/splits.ts';
test('valores em reais e percentuais exigem precisão de centavos', () => {
  assert.equal(hundredths('19,90'),1990);
  assert.equal(hundredths(0.29),29);
  for (const n of ['0.005',-1,Infinity,NaN,true,'','0x10','1e3','999999999999999.99'])
    assert.equal(hundredths(n),null);
});
test('rateio proporcional usa os maiores restos sem perder centavos', () => {
  for (let total=1;total<=1000;total++) {
    const amounts=byPercentage(total,{a:'33.33',b:'33.33',c:'33.34'});
    assert.equal(amounts.reduce((a,r)=>a+r.amount_cents,0),total);
  }
  assert.deepEqual(byPercentage(1,{b:'50',a:'50'}),[
    {userid:'a',amount_cents:1},{userid:'b',amount_cents:0}
  ]);
});
test('divisão manual ou percentual não aceita tolerância de centavos',()=>{
  assert.equal(byPercentage(300,{a:'50',b:'49.99'}),null);
  assert.equal(byPercentage(300,{a:'50',b:'50.01'}),null);
  assert.equal(prepareSplits(1000,{splits:[{userid:'a',amount_cents:999}]}),null);
});

import { expenseBalances } from '../lib/splits.ts';
const charge = { id:'e', paidbyuserid:'a', amount:10, currency:'BRL' };
const part = { expenseid:'e', participantuserid:'b', amountowed:8.01 };
test('saldo preserva divisão desigual e inclui terceiro sem participação com saldo zero',()=>{
  const rows = expenseBalances(['a','b','c'],[charge],[part,{...part,participantuserid:'a',amountowed:1.99}]);
  assert.deepEqual(rows.map(row => row.balance),[8.01,-8.01,0]);
  assert.equal(rows.reduce((acc,row)=>acc+Math.round(row.balance*100),0),0);
});
test('não substitui rateio ausente ou incoerente por divisão igualitária',()=>{
  for (const rows of [[], [part], [part,part], [{...part,amountowed:10,participantuserid:'c'}]])
    assert.equal(expenseBalances(['a','b'],[charge],rows),null);
  assert.equal(expenseBalances(['a','b'],[{...charge,currency:'USD'}],[{...part,amountowed:10}]),null);
});
