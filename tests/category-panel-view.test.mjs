import assert from 'node:assert/strict';
import test from 'node:test';
import { registerHooks } from 'node:module';
const hook=registerHooks({resolve(s,c,n){return s==='./groupSearch'?n(s+'.ts',c):n(s,c);}});
const { categoryPanelView, categoryDeletionUnconfirmed } = await import('../lib/categoryPanelView.ts');
hook.deregister();

const rows=[{id:'a',name:'Transporte',isarchived:false},{id:'b',name:'Café',isarchived:false},
  {id:'c',name:'Café antigo',isarchived:true}];

test('search and category visibility combine while preserving full active positions',()=>{
  const active=categoryPanelView(rows,'cafe','active');
  assert.equal(active.shownCount,1);
  assert.deepEqual(active.activeMatches.map(x=>x.id),['b']);
  assert.equal(active.activePosition.get('b'),2);
  assert.equal(active.activePosition.has('c'),false);
  assert.equal(categoryPanelView(rows,'cafe','archived').shownCount,1);
  assert.equal(categoryPanelView(rows,'cafe','all').shownCount,2);
  assert.equal(categoryPanelView(rows,'not-found','all').shownCount,0);
});
test('uncertain category deletion directs a check before retry instead of saying deleted',()=>{
  assert.match(categoryDeletionUnconfirmed('Café'),/Não foi possível confirmar.*Café.*lista recarregada.*antes de tentar/);
});
