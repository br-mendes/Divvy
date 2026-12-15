import assert from 'node:assert/strict';
import test from 'node:test';
import { balanceCalculatedAt, balancePresentation } from '../lib/balancePresentation.ts';

test('bounded balances label exact calendar dates and explain that acertos are excluded', () => {
  for (const [from,to,expected] of [
    ['2026-12-01','2026-12-14','01/12/2026 a 14/12/2026'],
    ['2026-12-01','','Desde 01/12/2026'],
    ['','2026-12-14','Até 14/12/2026'],
  ]) {
    const view = balancePresentation(from,to,'expenses_only');
    assert.equal(view.period,expected);
    assert.match(view.scope,/filtro não desconta acertos/);
  }
});

test('unfiltered balances differentiate confirmed adjustments from an expenses-only calculation', () => {
  const adjusted = balancePresentation('','','confirmed_payments');
  assert.equal(adjusted.period,'Todas as datas');
  assert.match(adjusted.scope,/Só entram acertos confirmados/);
  assert.match(adjusted.scope,/pendentes não são descontados/);
  for (const basis of ['expenses_only',undefined]) {
    assert.match(balancePresentation('','',basis).scope,/não desconta acertos/);
  }
});

test('timestamps use Brasília even near the UTC day boundary', () => {
  assert.match(balanceCalculatedAt('2026-12-15T01:20:00Z'),/14\/12\/2026.*22:20.*Brasília/);
  assert.equal(balanceCalculatedAt('invalid'),null);
  assert.equal(balanceCalculatedAt(),null);
});
