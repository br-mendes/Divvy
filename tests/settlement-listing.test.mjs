import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const hooks = registerHooks({ resolve(specifier, ctx, next) {
  if (specifier === './recurrence' || specifier === './splits') {
    return next(fileURLToPath(new URL(specifier + '.ts', ctx.parentURL)), ctx);
  }
  return next(specifier, ctx);
} });
const { readSettlementListing } = await import('../lib/settlementListing.ts');
hooks.deregister();

const id='00000000-0000-0000-0000-000000000001';
const other='00000000-0000-0000-0000-000000000002';
const row={id,from_user_id:id,to_user_id:other,amount_cents:10001,paid_on:'2026-12-14',status:'pending'};
const listing={records:[row],nextCursor:'abc_1',currentUser:id,today:'2026-12-15'};

test('complete settlement listing preserves cents and valid empty history', () => {
  assert.deepEqual(readSettlementListing(listing),listing);
  const empty={...listing,records:[],nextCursor:null};
  assert.deepEqual(readSettlementListing(empty),empty);
});
test('incomplete settlement listing is rejected as a whole', () => {
  for(const bad of [null,{...row,paid_on:null},{...row,to_user_id:null},{...row,amount_cents:'10001'},
    {...row,amount_cents:1.2},{...row,status:'unknown'}]){
    assert.equal(readSettlementListing({...listing,records:[row,bad]}),null);
  }
  for(const bad of [{...listing,nextCursor:null,currentUser:null},{...listing,today:'2026-02-30'},
    {...listing,nextCursor:'  '},{...listing,records:[]}]){
    assert.equal(readSettlementListing(bad),null);
  }
});
