import assert from 'node:assert/strict';
import test from 'node:test';
import { groupMonthRange, groupLast30Days } from '../lib/groupPeriod.ts';

test('mês anterior usa limites reais no fim do mês e na virada do ano',()=>{
  for(const [date,from,to] of [
    [new Date(2025,2,31,12),'2025-02-01','2025-02-28'],
    [new Date(2024,2,31,12),'2024-02-01','2024-02-29'],
    [new Date(2026,0,31,12),'2025-12-01','2025-12-31'],
    [new Date(2026,4,31,12),'2026-04-01','2026-04-30'],
  ]) assert.deepEqual(groupMonthRange(-1,date),{from,to});
  assert.deepEqual(groupMonthRange(0,new Date(2024,1,29,12)),{from:'2024-02-01',to:'2024-02-29'});
});

test('últimos 30 dias inclui hoje e exatamente 29 dias anteriores',()=>{
  assert.deepEqual(groupLast30Days(new Date(2024,2,15,12)),{from:'2024-02-15',to:'2024-03-15'});
  assert.deepEqual(groupLast30Days(new Date(2026,0,1,12)),{from:'2025-12-03',to:'2026-01-01'});
});
