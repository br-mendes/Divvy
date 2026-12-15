import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { monthlyRecurrenceBreakdown, nextRecurrenceLabel, recurringListingPresentation } from '../lib/recurrencePresentation.ts';

const rows = [
  { month: '2026-12', memberId: 'a', cents: 11 },
  { month: '2026-12', memberId: 'b', cents: 5 },
  { month: '2027-01', memberId: 'b', cents: 19 },
];

test('a previsão mensal mantém valores exatos e só filtra os meses e valores exibidos', () => {
  assert.deepEqual(monthlyRecurrenceBreakdown(rows, '').months.map(m => m.cents), [16, 19]);
  const one = monthlyRecurrenceBreakdown(rows, 'a');
  assert.deepEqual(one.months, [{ month: '2026-12', rows: [rows[0]], cents: 11 }]);
  assert.equal(one.visibleTotal, 11);
  assert.deepEqual([...one.totals], [['a', 11], ['b', 24]]);
  assert.deepEqual(monthlyRecurrenceBreakdown(rows, 'c').months, []);
  assert.equal(monthlyRecurrenceBreakdown(rows, 'c').visibleTotal, 0);
});

test('o cartão não anuncia lançamento pronto em grupo arquivado ou não elegível', () => {
  const active = { active: true, next_on: '2026-12-15' };
  const allowed = { archived: false, groupEligible: true };
  assert.equal(nextRecurrenceLabel(active, '2026-12-15', allowed), 'Pronta para lançar');
  assert.equal(nextRecurrenceLabel(active, '2026-12-14', allowed), 'Ativa, vencimento futuro');
  assert.match(nextRecurrenceLabel(active, '2026-12-15', { ...allowed, archived: true }), /arquivado/);
  assert.match(nextRecurrenceLabel(active, '2026-12-15', { ...allowed, groupEligible: false }), /não elegível/);
  assert.equal(nextRecurrenceLabel({ ...active, active: false }, '2026-12-15', allowed), 'Pausada');
});

test('falha de atualização preserva a lista anterior sem confundir erro com lista vazia', () => {
  assert.deepEqual(recurringListingPresentation(2, false, 'Falhou'), { rows: true, stale: true, empty: false });
  assert.deepEqual(recurringListingPresentation(2, true, ''), { rows: true, stale: true, empty: false });
  assert.deepEqual(recurringListingPresentation(0, false, 'Falhou'), { rows: false, stale: false, empty: false });
  assert.deepEqual(recurringListingPresentation(0, false, ''), { rows: false, stale: false, empty: true });
  assert.deepEqual(recurringListingPresentation(undefined, false, 'Falhou'), { rows: false, stale: false, empty: false });
  const code = readFileSync(new URL('../components/groups/RecurringPanel.tsx', import.meta.url), 'utf8');
  assert.match(code, /financialActionsBlocked\(\{ archived, busy, loading, loadError \}\)/);
  assert.match(code, /listingPresentation\.stale/);
});
