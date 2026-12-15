import assert from 'node:assert/strict';
import test from 'node:test';
import { parseExpenseAmount, expenseAmountDecimal, formatExpenseAmount } from '../lib/expenseAmountInput.ts';
import { hundredths, prepareSplits } from '../lib/splits.ts';

test('digita reais inteiros ou cola o formato brasileiro sem perder centavos', () => {
  for (const [input, cents] of [
    ['150', 15000], ['150,00', 15000], ['0,01', 1], ['0.05', 5], ['1,2', 120],
    [' R$ 1.234,56 ', 123456], ['1.002.345,60', 100234560], ['000,09', 9],
  ]) assert.equal(parseExpenseAmount(input), cents);
});

test('não corrige silenciosamente texto, sinais, separadores ambíguos ou precisão inválida', () => {
  for (const input of ['', '1.234', '1,234', '12.34,56', '1,000.25', '-150', '100 reais',
    '1e2', '+2', '10,', '1 000', '90071992547409,92']) {
    assert.equal(parseExpenseAmount(input), null, input);
  }
});

test('envia a representação decimal exata aceita pela API e rateia sem arredondar', () => {
  for (const cents of [1, 105, 123456, Number.MAX_SAFE_INTEGER]) {
    assert.equal(hundredths(expenseAmountDecimal(cents)), cents);
  }
  const cents = parseExpenseAmount('0,05');
  assert.deepEqual(prepareSplits(cents, { mode: 'equal', userIds: ['a', 'b'] }),
    [{ userid: 'a', amount_cents: 3 }, { userid: 'b', amount_cents: 2 }]);
});

test('a prévia não troca os centavos mesmo perto do limite de precisão', () => {
  assert.equal(formatExpenseAmount(123456), 'R$ 1.234,56');
  assert.equal(formatExpenseAmount(Number.MAX_SAFE_INTEGER), 'R$ 90.071.992.547.409,91');
});
