import assert from 'node:assert/strict';
import test from 'node:test';
import { registerHooks } from 'node:module';
const hook=registerHooks({resolve(s,c,n){return s.startsWith('./')&&!s.endsWith('.ts')?n(s+'.ts',c):n(s,c);}});
const { historicalPeriodRange }=await import('../lib/periodPanel.ts');
const { groupCardDate, groupCardMemberLabel }=await import('../lib/groupCardPresentation.ts');
hook.deregister();
const { filterBalanceMembers, balanceCurrency }=await import('../lib/balancePresentation.ts');

test('reapplying a history range requires two real calendar dates in ascending order',()=>{
  assert.deepEqual(historicalPeriodRange('2024-02-29','2024-02-29'),{from:'2024-02-29',to:'2024-02-29'});
  assert.equal(historicalPeriodRange('2026-02-29','2026-03-01'),null);
  assert.equal(historicalPeriodRange('2026-12-15','2026-12-14'),null);
  assert.equal(historicalPeriodRange(null,'2026-12-14'),null);
});
test('balance-card filters preserve server ordering and do not mutate the complete data',()=>{
  const rows=[{net_balance:1},{net_balance:-1},{net_balance:0}];
  assert.equal(filterBalanceMembers(rows,'all'),rows);
  assert.deepEqual(filterBalanceMembers(rows,'credit'),[rows[0]]);
  assert.deepEqual(filterBalanceMembers(rows,'debit'),[rows[1]]);
  assert.deepEqual(filterBalanceMembers(rows,'zero'),[rows[2]]);
  assert.equal(rows.length,3);
});
test('balance money uses the Brazilian decimal separator and grouping',()=>{
  const clean=text=>text.replace(/\u00a0/g,' ');
  assert.equal(clean(balanceCurrency(1234.56)),'R$ 1.234,56');
  assert.equal(clean(balanceCurrency(-0)),'R$ 0,00');
});
test('group cards fall back to valid dates and display only valid member counts',()=>{
  assert.equal(groupCardDate('invalid','2026-12-15'),'15/12/2026');
  assert.equal(groupCardDate('2026-12-15T00:30:00Z',null),'14/12/2026');
  assert.equal(groupCardDate('invalid',null),null);
  assert.equal(groupCardMemberLabel(1),'1 membro');
  assert.equal(groupCardMemberLabel(0),'0 membros');
  assert.equal(groupCardMemberLabel(-1),null);
  assert.equal(groupCardMemberLabel(1.5),null);
});
