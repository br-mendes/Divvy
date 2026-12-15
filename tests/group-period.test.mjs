import assert from 'node:assert/strict';
import test from 'node:test';
import { brasiliaGroupDay, groupAppliedPeriodLabel, groupMonthRange, groupLast30Days } from '../lib/groupPeriod.ts';

test('mês anterior usa limites reais no fim do mês e na virada do ano',()=>{
  for(const [date,from,to] of [
    [new Date('2025-03-31T12:00:00Z'),'2025-02-01','2025-02-28'],
    [new Date('2024-03-31T12:00:00Z'),'2024-02-01','2024-02-29'],
    [new Date('2026-01-31T12:00:00Z'),'2025-12-01','2025-12-31'],
    [new Date('2026-05-31T12:00:00Z'),'2026-04-01','2026-04-30'],
  ]) assert.deepEqual(groupMonthRange(-1,date),{from,to});
  assert.deepEqual(groupMonthRange(0,new Date('2024-02-29T12:00:00Z')),{from:'2024-02-01',to:'2024-02-29'});
});

test('últimos 30 dias inclui hoje e exatamente 29 dias anteriores',()=>{
  assert.deepEqual(groupLast30Days(new Date('2024-03-15T12:00:00Z')),{from:'2024-02-15',to:'2024-03-15'});
  assert.deepEqual(groupLast30Days(new Date('2026-01-01T12:00:00Z')),{from:'2025-12-03',to:'2026-01-01'});
});

test('presets resolve the civil day at the instant of action in Brasília',()=>{
  const before = new Date('2027-01-01T02:59:59Z');
  const after = new Date('2027-01-01T03:00:00Z');
  assert.equal(brasiliaGroupDay(before),'2026-12-31');
  assert.equal(brasiliaGroupDay(after),'2027-01-01');
  assert.deepEqual(groupMonthRange(0,before),{from:'2026-12-01',to:'2026-12-31'});
  assert.deepEqual(groupMonthRange(0,after),{from:'2027-01-01',to:'2027-01-31'});
  assert.deepEqual(groupLast30Days(before),{from:'2026-12-02',to:'2026-12-31'});
  assert.deepEqual(groupLast30Days(after),{from:'2026-12-03',to:'2027-01-01'});
});

test('applied label is localized and distinguishes open ranges and invalid dates',()=>{
  assert.equal(groupAppliedPeriodLabel('',''),'Todas as datas');
  assert.equal(groupAppliedPeriodLabel('2026-12-01',''),'Desde 01/12/2026, inclusive');
  assert.equal(groupAppliedPeriodLabel('','2026-12-14'),'Até 14/12/2026, inclusive');
  assert.equal(groupAppliedPeriodLabel('2026-12-01','2026-12-14'),'De 01/12/2026 a 14/12/2026, inclusive');
  assert.match(groupAppliedPeriodLabel('2026-02-29',''), /inválido/);
});
