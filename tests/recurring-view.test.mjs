import assert from 'node:assert/strict';
import test from 'node:test';
import {recurringCategory, recurringView, sortRecurringSchedules} from '../lib/recurringScheduleFilter.ts';
test('separa recorrências que já podem ser lançadas, futuras e pausadas',()=>{
 const rows=[{id:1,active:true,next_on:'2026-12-14'},{id:2,active:true,next_on:'2026-12-15'},
  {id:3,active:true,next_on:'2026-12-16'},{id:4,active:false,next_on:'2026-12-01'}];
 assert.equal(recurringView(rows,'all','2026-12-15'),rows);
 for(const [view,ids] of [['due',[1,2]],['upcoming',[3]],['paused',[4]]]) {
  assert.deepEqual(recurringView(rows,view,'2026-12-15').map(x=>x.id),ids);
 }
});

test('ordena as recorrências exibidas sem alterar a lista recebida nem arredondar valores',()=>{
 const rows=[
  {id:1, description:'Água 10', next_on:'2026-12-30', amount_cents:1001},
  {id:2, description:'Banda larga', next_on:'2026-12-15', amount_cents:1002},
  {id:3, description:'Agua 2', next_on:'2026-12-16', amount_cents:1001},
 ];
 assert.deepEqual(sortRecurringSchedules(rows,'date').map(x=>x.id),[2,3,1]);
 assert.deepEqual(sortRecurringSchedules(rows,'description').map(x=>x.id),[3,1,2]);
 assert.deepEqual(sortRecurringSchedules(rows,'amount').map(x=>x.id),[2,3,1]);
 assert.deepEqual(rows.map(x=>x.id),[1,2,3]);
});

test('usa o dia informado pelo servidor para separar vencidas, hoje e futuras',()=>{
 const rows=[
  {id:'ontem',active:true,next_on:'2026-12-31'},
  {id:'hoje',active:true,next_on:'2027-01-01'},
  {id:'amanhã',active:true,next_on:'2027-01-02'},
  {id:'pausada',active:false,next_on:'2027-01-01'},
 ];
 assert.deepEqual(recurringView(rows,'due','2027-01-01').map(x=>x.id),['ontem','hoje']);
 assert.deepEqual(recurringView(rows,'overdue','2027-01-01').map(x=>x.id),['ontem']);
 assert.deepEqual(recurringView(rows,'today','2027-01-01').map(x=>x.id),['hoje']);
 assert.deepEqual(recurringView(rows,'upcoming','2027-01-01').map(x=>x.id),['amanhã']);
 assert.deepEqual(recurringView(rows,'upcoming',''),[]);
 assert.deepEqual(recurringView(rows,'overdue','2027-01-02').map(x=>x.id),['ontem','hoje']);
});

test('categoria exata combina com o filtro de vencimento sem procurar na descrição',()=>{
 const rows=[
  {id:1,active:true,next_on:'2026-12-15',category:'utilities',description:'Internet'},
  {id:2,active:true,next_on:'2026-12-15',category:'other',description:'Contas'},
  {id:3,active:false,next_on:'2026-12-15',category:'utilities',description:'Água'},
 ];
 assert.equal(recurringCategory(rows,''),rows);
 assert.deepEqual(recurringCategory(recurringView(rows,'today','2026-12-15'),'utilities').map(row=>row.id),[1]);
 assert.deepEqual(recurringCategory(rows,'Contas'),[]);
});
