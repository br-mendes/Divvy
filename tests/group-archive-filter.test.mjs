import assert from 'node:assert/strict';
import test from 'node:test';
import { filterGroupStatus, searchGroups } from '../lib/groupSearch.ts';
import { readDashboardGroups } from '../lib/dashboardGroups.ts';

const groups = [
  {id:'1', name:'São Paulo', isarchived:true},
  {id:'2', name:'São Luís', isarchived:false},
  {id:'3', name:'Brasília', isarchived:null},
  {id:'4', name:'Goiânia'},
];

test('combina status e busca sem acento; preserva a lista completa por padrão', () => {
  assert.deepEqual(filterGroupStatus(groups,'all'),groups);
  assert.deepEqual(filterGroupStatus(groups,'active').map(g=>g.id),['2','3','4']);
  assert.deepEqual(searchGroups(filterGroupStatus(groups,'archived'),'sao').map(g=>g.id),['1']);
  assert.deepEqual(searchGroups(filterGroupStatus(groups,'archived'),'brasilia'),[]);
});

test('interpreta apenas o indicador booleano fornecido pelo serviço', async () => {
  assert.deepEqual(await readDashboardGroups(Response.json({ok:true,groups})), {kind:'success',groups});
  const broken = [{...groups[0], isarchived:'false'}];
  assert.deepEqual(await readDashboardGroups(Response.json({ok:true,groups:broken})), {kind:'unavailable'});
});
