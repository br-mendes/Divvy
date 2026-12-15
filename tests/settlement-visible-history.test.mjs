import test from 'node:test';
import assert from 'node:assert/strict';
import { filterSettlementDirection, visibleSettlementMoney, visibleSettlementTotals } from '../lib/settlementVisibleHistory.ts';

const base = { from_user_id:'me', to_user_id:'them', status:'confirmed', amount_cents:1 };
test('direction filters only the supplied page, preserving order and role boundaries',()=>{
  const received={...base,from_user_id:'friend',to_user_id:'me'};
  const others={...base,from_user_id:'friend'};
  const rows=[received,base,others];
  assert.deepEqual(filterSettlementDirection(rows,'me','all'),rows);
  assert.deepEqual(filterSettlementDirection(rows,'me','sent'),[base]);
  assert.deepEqual(filterSettlementDirection(rows,'me','received'),[received]);
  assert.deepEqual(filterSettlementDirection(rows,'me','others'),[others]);
  assert.deepEqual(filterSettlementDirection([],'me','received'),[]);
});
test('sums exact visible cents by active status and skips cancelled or rejected payments',()=>{
  const result=visibleSettlementTotals([
    {...base,amount_cents:Number.MAX_SAFE_INTEGER}, {...base,amount_cents:2},
    {...base,status:'pending',amount_cents:77},
    {...base,status:'rejected',amount_cents:200},
    {...base,status:'withdrawn',amount_cents:300},
  ]);
  assert.deepEqual(result,{confirmed:9007199254740993n,pending:77n});
  assert.equal(visibleSettlementMoney(result.confirmed).replace(/\s/g,''),'R$90.071.992.547.409,93');
  assert.equal(visibleSettlementMoney(result.pending).replace(/\s/g,''),'R$0,77');
  assert.deepEqual(visibleSettlementTotals([]),{confirmed:0n,pending:0n});
});
