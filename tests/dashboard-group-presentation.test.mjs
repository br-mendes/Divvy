import assert from 'node:assert/strict';
import test from 'node:test';
import {dashboardGroupTypeLabel} from '../lib/dashboardGroupPresentation.ts';
import {searchGroups,filterGroupStatus} from '../lib/groupSearch.ts';
test('apresenta apenas tipos conhecidos, em português',()=>{
  for(const [key,label] of [['trip','Viagem'],['group','Grupo'],['home','Casa'],['outro',null],[null,null],[undefined,null]]) {
    assert.equal(dashboardGroupTypeLabel(key),label);
  }
});
test('busca de criação não torna grupos arquivados elegíveis',()=>{
  const rows=[{name:'Viagem São Paulo',isarchived:true},{name:'Viagem São Luís',isarchived:false}];
  assert.deepEqual(searchGroups(filterGroupStatus(rows,'active'),'sao').map(g=>g.name),['Viagem São Luís']);
  assert.deepEqual(filterGroupStatus(rows,'archived').map(g=>g.name),['Viagem São Paulo']);
});
