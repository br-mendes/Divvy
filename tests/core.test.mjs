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
test('usa painel como destino padrão',()=>{
  for (const path of [null,'','https://example.org','//example.org','/\\example.org','/x/..//example.org'])
    assert.equal(sanitizeNextPath(path),'/dashboard');
});
