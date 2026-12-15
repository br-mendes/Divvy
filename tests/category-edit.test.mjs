import assert from 'node:assert/strict';
import test from 'node:test';
import { categoryEditPatch, categoryInputColor } from '../lib/categoryEdit.ts';

test('renomear uma categoria não sobrescreve a cor ausente ou legada', () => {
  for (const color of [null,'rgb(0, 0, 0)','#AABBCC']) {
    assert.deepEqual(categoryEditPatch({name:'Antiga',color},' Nova ',categoryInputColor(color)), {name:'Nova'});
  }
});
test('alterar só a cor não reenvia o nome ou a slug; não envia nada se não houve mudança', () => {
  const old={name:' Luz ',color:'#AABBCC'};
  assert.deepEqual(categoryEditPatch(old,' Luz ','#123456'),{color:'#123456'});
  assert.deepEqual(categoryEditPatch(old,'Luz','#aabbcc'),{});
  assert.deepEqual(categoryEditPatch({name:'Luz',color:null},'Luz','#64748b'),{});
});


test('color removal uses the nullable contract and explicit gray remains selectable', () => {
  const old = { name: 'Luz', color: '#123456' };
  assert.deepEqual(categoryEditPatch(old, 'Luz', null), {color:null});
  assert.deepEqual(categoryEditPatch({name:'Luz',color:null}, 'Luz', null), {});
  assert.deepEqual(categoryEditPatch({name:'Luz',color:null}, 'Luz', '#64748B', true), {color:'#64748b'});
  assert.deepEqual(categoryEditPatch({name:'Luz',color:'#64748B'}, 'Luz', '#64748b', true), {});
});
