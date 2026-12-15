import assert from 'node:assert/strict';
import test from 'node:test';
import {registerHooks} from 'node:module';
const hook=registerHooks({resolve(s,c,n){return s.startsWith('./')&&!s.endsWith('.ts')?n(s+'.ts',c):n(s,c);}});
const {readGroupClosureState,groupClosureRecoveryMessage}=await import('../lib/groupClosure.ts');
hook.deregister();
const group=(isarchived,canClose,id='grupo')=>({ok:true,group:{id,isarchived},canClose});

test('reconciliation trusts only explicit group state for the requested group',()=>{
  assert.equal(readGroupClosureState(group(true,undefined),'GRUPO'),'closed');
  assert.equal(readGroupClosureState(group(false,true),'GRUPO'),'open');
  for(const body of [null,{},group(true,undefined,'outro'),group(false,true,'outro'),group('false',true),group(null,true),{...group(true,false),ok:false}])
    assert.equal(readGroupClosureState(body,'GRUPO'),'unavailable');
});
test('a later retry stays blocked if the status or permission to close is not confirmed',()=>{
  for(const permission of [undefined,false,'true']) assert.equal(readGroupClosureState(group(false,permission),'grupo'),'unavailable');
  assert.match(groupClosureRecoveryMessage('unavailable'),/antes de enviar outro pedido/);
  assert.doesNotMatch(groupClosureRecoveryMessage('unavailable'),/continua aberto|ainda está aberto/);
});
test('a known rejection remains visible after a successful read of the still-open group',()=>{
  const actual=groupClosureRecoveryMessage('open','Cada recebedor deve confirmar.');
  assert.match(actual,/^Cada recebedor deve confirmar\./);
  assert.match(actual,/ainda está aberto/);
  assert.match(actual,/saldos atualizados/);
});
