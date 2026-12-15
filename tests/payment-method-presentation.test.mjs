import test from 'node:test';
import assert from 'node:assert/strict';
import { POPULAR_BANKS } from '../lib/constants.ts';
import { paymentMethodLabel, pixKeyFields } from '../lib/paymentMethodPresentation.ts';

test('payment method titles use public descriptors, never details or unknown codes', () => {
  const pix = { type: 'pix', pix_key_type: 'email', pix_key: 'fixture@example.test' };
  assert.equal(paymentMethodLabel(pix, POPULAR_BANKS), 'Chave Pix · E-mail');
  assert.equal(paymentMethodLabel({ ...pix, pix_key_type: 'toString' }, POPULAR_BANKS), 'Chave Pix');
  assert.equal(paymentMethodLabel({ type: 'bank_account', bank_id: '001', account_number: '000023' }, POPULAR_BANKS), 'Conta bancária · Banco do Brasil');
  assert.equal(paymentMethodLabel({ type: 'bank_account', bank_id: 'unknown' }, POPULAR_BANKS), 'Conta bancária');
});

test('Pix input hints and keyboards match the selected type without changing the submitted input', () => {
  assert.equal(pixKeyFields('cpf').inputMode, 'numeric');
  assert.equal(pixKeyFields('email').inputMode, 'email');
  assert.match(pixKeyFields('phone').hint, /DDD/);
  assert.match(pixKeyFields('random').hint, /exatamente/);
  assert.equal(pixKeyFields('__proto__'), null);
});
