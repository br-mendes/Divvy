import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import test from 'node:test';
const hook=registerHooks({resolve(s,c,n){return s.startsWith('./')&&!s.endsWith('.ts')?n(s+'.ts',c):n(s,c);}});
const { displayedExpenseDate,displayedExpenseAmount,displayedExpenseCategory }=await import('../lib/expenseDisplay.ts');
hook.deregister();
test('exibe despesas com formato brasileiro e não inventa valores',()=>{
 assert.equal(displayedExpenseDate('2026-12-15T00:00:00Z'),'15/12/2026');
 assert.equal(displayedExpenseDate('2026-02-30'),'Data indisponível');
 assert.equal(displayedExpenseDate(null),'Data não informada');
 assert.deepEqual(displayedExpenseAmount('1234.56'),{cents:123456,label:'R$ 1.234,56'});
 for(const invalid of [null,0,-1,'15,999','inválido',Infinity])assert.equal(displayedExpenseAmount(invalid),null);
 assert.equal(displayedExpenseCategory('food'),'Alimentação');
 assert.equal(displayedExpenseCategory('Mercado Municipal'),'Mercado Municipal');
});
