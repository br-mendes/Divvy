import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const hooks = registerHooks({ resolve(specifier, ctx, next) {
  if (specifier === './recurrence' || specifier === './splits' || specifier==='./settlementDecisionDetails') {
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

test('live listing and mutation receipts bind exact group/actor/attempt and HTTP statuses',async()=>{
 const { scopedSettlementReceipt }=await import('../lib/settlementListing.ts');
 const group='10000000-0000-0000-0000-000000000001', request='20000000-0000-0000-0000-000000000001';
 const scoped={groupId:group,userId:id};
 const full={...row,created_at:'2026-12-14T00:00:00.123456Z',decided_at:null,decided_by:null};
 assert.equal(readSettlementListing({...listing,groupId:group,records:[full],nextCursor:null},scoped)?.records.length,1);
 assert.equal(readSettlementListing({...listing,groupId:other,records:[full],nextCursor:null},scoped),null);
 assert.equal(readSettlementListing({...listing,groupId:group,records:[full,full],nextCursor:null},scoped),null);
 assert.equal(readSettlementListing({...listing,groupId:group,records:[row],nextCursor:null},scoped),null);
 assert.equal(readSettlementListing({...listing,groupId:group,records:[full]},scoped),null);
 const scope={...scoped,requestId:request},body={record:full,groupId:group,currentUser:id,requestId:request};
 assert.equal(scopedSettlementReceipt(body,scope,201,'POST'),true);
 assert.equal(scopedSettlementReceipt(body,scope,200,'POST'),true);
 assert.equal(scopedSettlementReceipt({...body,record:null},scope,200,'GET'),true);
 for(const status of [202,206,400,401,403,409,503]) assert.equal(scopedSettlementReceipt(body,scope,status,'POST'),false);
 for(const update of [{currentUser:other},{groupId:other},{requestId:other},{record:row},{ok:false},{record:{...full,from_user_id:other}}]) {
   assert.equal(scopedSettlementReceipt({...body,...update},scope,201,'POST'),false);
 }
 const terminal={...full,status:'confirmed',decided_at:full.created_at,decided_by:other};
 assert.equal(scopedSettlementReceipt({...body,record:terminal},scope,201,'POST'),false);
 assert.equal(scopedSettlementReceipt({...body,record:terminal},scope,200,'POST'),true);
 const patch={record:terminal,groupId:group,currentUser:other};
 assert.equal(scopedSettlementReceipt(patch,{groupId:group,userId:other},200,'PATCH'),true);
 assert.equal(scopedSettlementReceipt(patch,{groupId:group,userId:id},200,'PATCH'),false);
});
