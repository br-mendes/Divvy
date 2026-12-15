import assert from 'node:assert/strict';
import test from 'node:test';
import { settlementClipboardText, tryCopySettlement } from '../lib/settlementClipboard.ts';
import { settlementMoney } from '../lib/settlement.ts';

test('automatic copy and selectable fallback share the same dates, scope, and exact cents', async () => {
  const period = 'Dezembro de 2026';
  const scope = 'Não desconta pagamentos.';
  const lines = ['Ana paga ' + settlementMoney(1201) + ' a Bruno', 'Ana paga ' + settlementMoney(1) + ' a Caio'];
  const exact = settlementClipboardText(period,scope,lines);
  assert.deepEqual(exact.split('\n'), ['Sugestão de liquidação · '+period,scope,...lines]);
  assert.match(exact,/12,01/);
  assert.match(exact,/0,01/);
  let copied;
  assert.equal(await tryCopySettlement(exact,{writeText:async text=>{copied=text;}}),true);
  assert.equal(copied,exact);
});
test('rejection or absence requires manual copy and must not claim success', async () => {
  assert.equal(await tryCopySettlement('texto',undefined),false);
  assert.equal(await tryCopySettlement('texto',{writeText:async()=>{throw new Error('denied');}}),false);
});
