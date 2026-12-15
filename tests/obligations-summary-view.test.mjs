import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { presentObligationsRows } from '../lib/obligationsSummaryView.ts';

const record = (id, bookedDebtCents, projectedRecurrenceCents) => ({ id, bookedDebtCents, projectedRecurrenceCents, name: '' });
const inactiveAmount = record('a', 0, 0);
const booked = record('b', 200, 0);
const projected = record('c', 0, 200);
const largest = record('d', 300, 200);
const rows = Object.freeze([inactiveAmount,booked,projected,largest]);
const names = new Map([['b','Zebra'],['c','Água']]);
const ui = readFileSync(new URL('../components/groups/GroupObligationsSummary.tsx', import.meta.url),'utf8');

test('orders groups by due amount, also accounting for projected recurrence and then group name', () => {
  assert.deepEqual(presentObligationsRows(rows,names,false),[largest,projected,booked,inactiveAmount]);
  assert.equal(rows[0],inactiveAmount);
});

test('only-owing view retains accrual-only groups and does not replace card total', () => {
  assert.deepEqual(presentObligationsRows(rows,names,true),[largest,projected,booked]);
  assert.deepEqual(presentObligationsRows([inactiveAmount],names,true),[]);
  assert.match(ui, /formatDebtCents\(summary\.total\)/);
  assert.match(ui, /Nenhum grupo ativo tem valor a pagar nesta consulta/);
});

test('month explains the scope of projections separately from historical debt', () => {
  assert.match(ui, /Recorrências previstas para <strong>\{dashboardMonthLabel\(summary\.month\)\}/);
  assert.match(ui, /O saldo em aberto inclui despesas de outros meses/);
});
