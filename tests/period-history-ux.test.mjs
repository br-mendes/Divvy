import assert from 'node:assert/strict';
import test from 'node:test';
import { periodHistoryView } from '../lib/periodHistory.ts';
import { periodClosedAtLabel } from '../lib/periodClosedAt.ts';

test('alterna ordem por início sem mudar o filtro de status ou os dados recebidos', () => {
  const rows=[
    {id:'a',period_from:'2026-11-20',period_to:'2026-12-02',status:'closed'},
    {id:'b',period_from:'2026-12-13',period_to:'2026-12-15',status:'closed'},
    {id:'c',period_from:'2026-10-01',period_to:'2026-10-30',status:'open'},
    {id:'d',period_from:'2026-11-20',period_to:'2026-11-25',status:'closed'},
  ];
  assert.deepEqual(periodHistoryView(rows,'closed').map(x=>x.id),['b','a','d']);
  assert.deepEqual(periodHistoryView(rows,'closed','oldest').map(x=>x.id),['d','a','b']);
  assert.deepEqual(rows.map(x=>x.id),['a','b','c','d']);
});

test('exibe fechamento no horário de Brasília, inclusive se mudar a data', () => {
  assert.match(periodClosedAtLabel('2026-12-15T01:45:52.123+00:00'), /14\/12\/2026.*22:45/);
  assert.match(periodClosedAtLabel('2026-12-14T22:45:52-03:00'), /14\/12\/2026.*22:45/);
  for (const value of [null,'', '2026-12-15', '2026-12-15T01:45:52', '2026-13-15T01:45:52Z']) assert.equal(periodClosedAtLabel(value),null);
});
