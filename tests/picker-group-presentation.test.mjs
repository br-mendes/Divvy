import assert from 'node:assert/strict';
import test from 'node:test';
import { registerHooks } from 'node:module';
const hook=registerHooks({resolve(s,c,n){return s.startsWith('./')&&!s.endsWith('.ts')?n(s+'.ts',c):n(s,c);}});
const {pickerGroupLabels,searchPickerGroups}=await import('../lib/pickerGroupPresentation.ts');
hook.deregister();
const a={id:'11111111-0000-4000-8000-000000000001',name:' RepÚblica ',description:'água'};
const b={id:'11111111-0000-4000-8000-000000000002',name:'republica'};
const c={id:'22222222-0000-4000-8000-000000000003',name:'Viagem'};
test('homônimos sem distinção de acento ou caixa ganham rótulos diferentes',()=>{
 const labels=pickerGroupLabels([a,b,c]);
 assert.equal(labels.get(a.id),'RepÚblica · 11111111…0001');
 assert.equal(labels.get(b.id),'republica · 11111111…0002');
 assert.equal(labels.get(c.id),'Viagem');
});
test('busca por prefixo de ID preserva escopo da entrada e busca textual',()=>{
 assert.deepEqual(searchPickerGroups([a,b,c],'11111111'),[a,b]);
 assert.deepEqual(searchPickerGroups([b,c],a.id),[]);
 assert.deepEqual(searchPickerGroups([a,b,c],'republica agua'),[a]);
});
