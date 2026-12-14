import test from 'node:test';
import assert from 'node:assert/strict';
import { suggestSettlement, settlementMoney } from '../lib/settlement.ts';
import { expenseBalancesCents } from '../lib/splits.ts';

const balances = values => values.map(([userId,balanceCents])=>({userId,balanceCents}));

test('produz quem paga quem e resolve todos os saldos sem perder centavos', () => {
  const participants=balances([['d1',-999],['d2',-867],['c1',1577],['c2',289],['zero',0]]);
  const proposal=suggestSettlement(participants);
  assert.deepEqual(proposal,[
    {fromUserId:'d1',toUserId:'c1',amountCents:999},
    {fromUserId:'d2',toUserId:'c1',amountCents:578},
    {fromUserId:'d2',toUserId:'c2',amountCents:289},
  ]);
  const net=new Map(participants.map(({userId,balanceCents})=>[userId,balanceCents]));
  for(const {fromUserId,toUserId,amountCents} of proposal) {
    assert.notEqual(fromUserId,toUserId);
    assert(amountCents>0);
    net.set(fromUserId,net.get(fromUserId)+amountCents);
    net.set(toUserId,net.get(toUserId)-amountCents);
  }
  assert([...net.values()].every(c=>c===0));
});

test('empates não dependem da ordem de retorno do banco', () => {
  const data=balances([['D',-10],['B',10],['C',-10],['A',10]]);
  assert.deepEqual(suggestSettlement(data),suggestSettlement([...data].reverse()));
  assert.deepEqual(suggestSettlement(data),[
    {fromUserId:'C',toUserId:'A',amountCents:10},
    {fromUserId:'D',toUserId:'B',amountCents:10},
  ]);
});

test('saldo zerado não sugere transferência; entradas inválidas não geram proposta', () => {
  assert.deepEqual(suggestSettlement([]),[]);
  assert.deepEqual(suggestSettlement(balances([['a',0],['b',0]])),[]);
  for(const items of [[['a',-1],['b',2]],[['a',-1],['a',1]],[['a',0.5],['b',-0.5]],
    [['a',Infinity]],[['',0]],[['a',Number.MAX_SAFE_INTEGER+1]]])
    assert.equal(suggestSettlement(balances(items)),null);
});

test('parcelas em reais passam ao algoritmo em centavos e valores altos permanecem exatos', () => {
  const charges=[{id:'e',paidbyuserid:'a',amount:19.91,currency:'BRL'}];
  const rows=[
    {expenseid:'e',participantuserid:'a',amountowed:9.95},
    {expenseid:'e',participantuserid:'b',amountowed:9.96},
  ];
  const accounts=expenseBalancesCents(['a','b'],charges,rows);
  assert.deepEqual(suggestSettlement(accounts),[{fromUserId:'b',toUserId:'a',amountCents:996}]);
  assert.equal(expenseBalancesCents(['a','b'],charges,rows.slice(0,1)),null);
  assert.equal(expenseBalancesCents(['a','b'],[{...charges[0],currency:'USD'}],rows),null);
  assert.equal(suggestSettlement(balances([['a',-Number.MAX_SAFE_INTEGER],['b',Number.MAX_SAFE_INTEGER]]))[0].amountCents,Number.MAX_SAFE_INTEGER);
  assert.equal(settlementMoney(Number.MAX_SAFE_INTEGER).replace(/\s/g,''),'R$90.071.992.547.409,91');
});
