import assert from 'node:assert/strict';
import test from 'node:test';
import {periodHistoryView} from '../lib/periodHistory.ts';
test('filtra períodos abertos e fechados e ordena os mais recentes sem mudar a lista original',()=>{
 const rows=[{id:'a',status:'closed',period_from:'2025-01-01'},{id:'b',status:'open',period_from:'2026-12-01'},{id:'c',status:'closed',period_from:'2026-01-01'}];
 assert.deepEqual(periodHistoryView(rows,'all').map(x=>x.id),['b','c','a']);
 assert.deepEqual(periodHistoryView(rows,'closed').map(x=>x.id),['c','a']);
 assert.deepEqual(periodHistoryView(rows,'open').map(x=>x.id),['b']);
 assert.deepEqual(rows.map(x=>x.id),['a','b','c']);
});
