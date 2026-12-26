import { registerHooks } from 'node:module';
import assert from 'node:assert/strict';
import test from 'node:test';

const hook = registerHooks({resolve(specifier, context, next) {
  if (specifier === '@/lib/supabase/server') return next('data:text/javascript,export const expenseClient=async()=>globalThis.expenseFixture;export const createSupabaseServerClient=expenseClient;',context);
  if (specifier === 'next/server') return next('next/server.js',context);
  if (specifier.startsWith('@/')) return next(new URL('../'+specifier.slice(2)+'.ts',import.meta.url).href,context);
  return next(specifier,context);
}});
const root='../app/api/groups/[divvyId]/expenses/';
const { GET, PUT, DELETE } = await import(root+'[expenseId]/route.ts');
const { GET: getSplits, POST: saveSplits } = await import(root+'[expenseId]/splits/route.ts');
const { GET: list, POST: create } = await import(root+'route.ts');
const legacy = await import('../app/api/expenses/[id]/route.ts');
const unlock = await import('../app/api/expenses/[id]/unlock/route.ts');
const { expenseRevisionTag, expenseRevisionFromTag } = await import('../lib/expenseRevision.ts');
hook.deregister();

const group='25000000-0000-0000-0000-000000000001';
const other='25000000-0000-0000-0000-000000000002';
const expenseId='25500000-0000-0000-0000-000000000001';
const actor='00000000-0000-0000-0000-000000000001';
const participant='00000000-0000-0000-0000-000000000002';
const path={divvyId:group,expenseId};
const context={params:Promise.resolve(path)};
const read=()=>GET(new Request('https://example.test/despesa'),context);
const splitRead=()=>getSplits(new Request('https://example.test/splits'),context);
const request=(handler,{method='PUT',tag='"3"',body={amount:'2',splits:[{userid:actor,amountCents:200}]}}={})=>
  handler(new Request('https://example.test/despesa',{method,headers:tag===null?{}:{'If-Match':tag},body:typeof body==='string'?body:JSON.stringify(body)}),context);
const listRead=(query='')=>list(new Request('https://example.test/despesas'+query),context);

const expense={id:expenseId,divvyid:group,paidbyuserid:actor,amount:'2',locked:false,revision:'3'};
const snapshot={expense,count:2,splits:[{userid:actor,amount:'1.01'},{userid:participant,amount:'0.99'}]};
const receipt={id:expenseId,divvyid:group,revision:'6',amount:2,paidbyuserid:actor,date:'2026-12-25',category:'food',description:'create'};
function setup({signedIn=true,readData=snapshot,readError=null,writeData=receipt,writeError=null,member=true,memberError=null,
  listData=[expense],count=1,listError=null,missingColumn=false,deleteData={id:expenseId},deleteError=null}={}) {
  const calls=[],queries=[];
  let listReads=0;
  globalThis.expenseFixture={
    auth:{getUser:async()=>({data:{user:signedIn?{id:actor}:null},error:null})},
    async rpc(name,args) {
      calls.push([name,args]);
      if (name==='divvy_read_expense_edit') return {data:readData,error:readError};
      return {data:writeData,error:writeError};
    },
    from(table) {
      const qstate={table,filters:[],order:[]}; queries.push(qstate);
      const q={
        select:(s,options)=>{qstate.selection=s;qstate.options=options;return q;},
        eq:(k,v)=>{qstate.filters.push([k,v]);return q;},
        delete:()=>{qstate.method='delete';return q;},
        order:(k,o)=>{qstate.order.push([k,o]);return q;},
        gte:(k,v)=>{qstate.filters.push(['gte',k,v]);return q;},
        lt:(k,v)=>{qstate.filters.push(['lt',k,v]);return q;},
        maybeSingle:async()=>table==='divvy_members'?{data:member?{user_id:actor}:null,error:memberError}:{data:deleteData,error:deleteError},
        then(resolve) {
          listReads++;
          return resolve(missingColumn&&listReads===1?{error:{code:'42703'}}:{data:listData,error:listError,count});
        }
      };
      return q;
    }
  };
  return {calls,queries};
}
function cache(res,expected='no-store') { assert.equal(res.headers.get('cache-control'),expected); }
test('decimal revisions stay exact and strong',()=>{
  for (const valid of ['1','9007199254740993','9223372036854775807']) {
    assert.equal(expenseRevisionTag(valid),'"'+valid+'"'); assert.equal(expenseRevisionFromTag('"'+valid+'"'),valid);
  }
  for (const invalid of [null,0,'0','01','-1','1.0','9223372036854775808','99999999999999999999','W/"1"','*','"1","2"']) {
    assert.equal(expenseRevisionTag(invalid),null);
  }
  for (const invalid of ['"0"','"01"','"-1"','"1.0"','"9223372036854775808"','W/"1"','*','"1","2"','1']) assert.equal(expenseRevisionFromTag(invalid),null);
});
test('detail/splits without session do not read',async()=>{
  const state=setup({signedIn:false});
  for (const res of [await read(),await splitRead(),await request(PUT),await request(saveSplits,{method:'POST'}),await request(DELETE,{method:'DELETE'})]) {
    assert.equal(res.status,401);cache(res);
  }
  assert.deepEqual(state.calls,[]);assert.deepEqual(state.queries,[]);
});
test('one atomic receipt with actor-bound data, exact scope and ETag for detail and splits',async()=>{
  const state=setup();
  const result=await read();
  assert.equal(result.status,200);cache(result,'private, no-store');assert.equal(result.headers.get('etag'),'"3"');
  assert.deepEqual(await result.json(),{ok:true,expense,splits:[{userid:actor,amount_cents:101},{userid:participant,amount_cents:99}],authMode:'cookie',userId:actor});
  const splits=await splitRead();
  assert.equal(splits.status,200);assert.equal(splits.headers.get('etag'),'"3"');
  assert.deepEqual(await splits.json(),{ok:true,divvyId:group,expenseId,splits:[{userid:actor,amount_cents:101},{userid:participant,amount_cents:99}]});
  assert.deepEqual(state.calls,[['divvy_read_expense_edit',{p_group:group,p_expense:expenseId}],['divvy_read_expense_edit',{p_group:group,p_expense:expenseId}]]);
});
test('detail preserves null amount and lock',async()=>{
  setup({readData:{...snapshot,expense:{...expense,amount:null,locked:null}}});
  const result=await read();assert.equal(result.status,200);
  const body=await result.json();assert.equal(body.expense.amount,null);assert.equal(body.expense.locked,null);
});
for (const [opts,status] of [
  [{readData:null},404],
  [{readError:{code:'42501',message:'private error'}},403],
  [{readError:{code:'22023'}},400],
  [{readError:{code:'PGRST202',message:'private error'}},503],
  [{readData:{...snapshot,expense:{...expense,divvyid:other}}},503],
  [{readData:{...snapshot,expense:{...expense,id:other}}},503],
  [{readData:{...snapshot,expense:{...expense,revision:3}}},503],
  [{readData:{...snapshot,expense:{...expense,locked:'false'}}},503],
  [{readData:{...snapshot,count:3}},503],
  [{readData:{...snapshot,count:1001,splits:Array(1001).fill(snapshot.splits[0])}},503],
  [{readData:{...snapshot,splits:[snapshot.splits[0],snapshot.splits[0]]}},503],
  [{readData:{...snapshot,splits:[{userid:actor,amount:'1.001'},snapshot.splits[1]]}},409],
  [{readData:{...snapshot,splits:[null,snapshot.splits[1]]}},503],
  [{readData:{...snapshot,splits:null}},503],
  [{readData:[]},503],
]) test('detail fails closed: '+JSON.stringify(opts).slice(0,120),async()=>{
  setup(opts); const result=await read();
  assert.equal(result.status,status);cache(result);assert.equal(result.headers.get('etag'),null);
  assert.doesNotMatch(JSON.stringify(await result.json()),/private error|revision/);
});
test('missing, wildcard, zero, weak, malformed and out-of-range If-Match never write',async()=>{
  const state=setup();
  for(const [tag,status] of [[null,428],['*',400],['"0"',400],['W/"3"',400],['"9223372036854775808"',400],['"1","3"',400]]) {
    for(const res of [await request(PUT,{tag}),await request(saveSplits,{method:'POST',tag})]) {assert.equal(res.status,status);cache(res);}
  }
  assert.deepEqual(state.calls,[]);
});
test('full expense edit passes decimal revision to supported CAS RPC and requires matching new receipt',async()=>{
  const state=setup({writeData:{...receipt,revision:'9007199254740994'}});
  const res=await request(PUT,{tag:'"9007199254740993"'});
  assert.equal(res.status,200);cache(res,'private, no-store');assert.equal(res.headers.get('etag'),'"9007199254740994"');
  assert.deepEqual(state.calls,[['divvy_update_expense_revision',{p_group:group,p_expense:expenseId,p_revision:'9007199254740993',p_fields:{cents:200},p_splits:[{userid:actor,amount_cents:200}]}]]);
});
test('split-only edit computes from same revision, then uses CAS',async()=>{
  const state=setup();const res=await request(saveSplits,{method:'POST',body:{mode:'equal',userIds:[actor,participant]}});
  assert.equal(res.status,200);assert.equal(res.headers.get('etag'),'"6"');
  assert.deepEqual(state.calls,[['divvy_read_expense_edit',{p_group:group,p_expense:expenseId}],
    ['divvy_update_expense_revision',{p_group:group,p_expense:expenseId,p_revision:'3',p_fields:{},p_splits:[{userid:actor,amount_cents:100},{userid:participant,amount_cents:100}]}]]);
});
test('partial edit amount uses current version snapshot',async()=>{
  const state=setup({writeData:{...receipt,description:'novo'}});const res=await request(PUT,{body:{description:'novo',mode:'equal',userIds:[actor]}});
  assert.equal(res.status,200);assert.deepEqual(state.calls[1][1].p_fields,{cents:200,description:'novo'});
});
for (const [opts,tag,status] of [
  [{},'"2"',409],
  [{readData:{...snapshot,expense:{...expense,locked:null}}},'"3"',409],
  [{readData:null},'"3"',404],
  [{readData:{...snapshot,expense:{...expense,amount:null}}},'"3"',400],
]) test('split read before write rejects unsafe state '+status+JSON.stringify(opts).slice(0,90),async()=>{
  const state=setup(opts);const res=await request(saveSplits,{method:'POST',tag,body:{mode:'equal',userIds:[actor]}});
  assert.equal(res.status,status);assert.equal(state.calls.length,1);assert.equal(state.calls[0][0],'divvy_read_expense_edit');
});
for (const [code,status] of [['P1481',409],['55P03',409],['40P01',409],['P0001',409],['P0002',404],['42501',403],['22023',400],['PGRST202',503],['42883',503],['XX000',500],['P1471',409],['P1472',410]]) {
  test('edit handles SQL '+code+' without internal detail',async()=>{
    const state=setup({writeError:{code,message:'internal error'}});
    const res=await request(PUT);assert.equal(res.status,status);cache(res);
    assert.doesNotMatch(JSON.stringify(await res.json()),/internal error/);assert.equal(state.calls.length,1);
  });
}
for (const bad of [null,[],{...receipt,divvyid:other},{...receipt,id:other},{...receipt,revision:6},{...receipt,revision:'3'},{...receipt,revision:'1'}]) {
  test('malformed or nonadvancing edit receipt is not success: '+JSON.stringify(bad),async()=>{
    setup({writeData:bad});const res=await request(PUT);assert.equal(res.status,503);cache(res);assert.equal(res.headers.get('etag'),null);
  });
}
test('invalid JSON, invalid amount, invalid fields and incomplete allocation do not write',async()=>{
  const state=setup();
  for(const body of ['{',[],{amount:'0',splits:[]},{amount:'2',date:'',splits:[{userid:actor,amountCents:200}]},{amount:'2',splits:[{userid:actor,amountCents:199}]}]) {
    assert.equal((await request(PUT,{body})).status,400);
  }
  assert.deepEqual(state.calls,[]);
});
test('creation keeps original and idempotent RPC with no edit precondition',async()=>{
  const {revision,...creationReceipt}=receipt;
  const state=setup({writeData:creationReceipt});
  const body=JSON.stringify({amount:'2',date:'2026-12-25',category:'food',description:'create',splits:[{userid:actor,amountCents:200}]});
  const original=await create(new Request('https://example.test',{method:'POST',body}),context);
  assert.equal(original.status,201);assert.equal(state.calls[0][0],'divvy_save_expense');assert.equal(state.calls[0][1].p_expense,null);
  const key='25500000-0000-0000-0000-000000000123';
  const once=await create(new Request('https://example.test',{method:'POST',body,headers:{'Idempotency-Key':key}}),context);
  assert.equal(once.status,201);assert.equal(state.calls[1][0],'divvy_create_expense_once');assert.equal(state.calls[1][1].p_request,key);
  const bad=await create(new Request('https://example.test',{method:'POST',body,headers:{'Idempotency-Key':'invalid'}}),context);
  assert.equal(bad.status,400);assert.equal(state.calls.length,2);
});
test('list date bounds, exact count, group filter and unknown values are preserved',async()=>{
  const state=setup({listData:[{...expense,amount:null,locked:null}]});
  const res=await listRead('?from=2026-12-01&to=2026-12-31');
  assert.equal(res.status,200);cache(res,'private, no-store');
  const row=(await res.json()).expenses[0];assert.equal(row.amount,null);assert.equal(row.locked,null);
  assert.deepEqual(state.queries[0].filters,[['divvy_id',group],['user_id',actor]]);
  assert.deepEqual(state.queries[1].options,{count:'exact'});
  assert.deepEqual(state.queries[1].filters,[['divvyid',group],['gte','date','2026-12-01'],['lt','date','2027-01-01']]);
});
test('invalid periods fail before any query',async()=>{
  const state=setup();
  for (const query of ['?from=2026-02-30','?from=2026-12-02&to=2026-12-01','?from=2026-12-01&from=2026-12-02']) assert.equal((await listRead(query)).status,400);
  assert.deepEqual(state.queries,[]);
});
for(const [opts,status] of [
  [{signedIn:false},401], [{member:false},403], [{memberError:{code:'XX000'}},503],
  [{count:2},503], [{count:null},503], [{listData:null},503], [{listError:{code:'XX000'}},503],
  [{listError:{code:'42703'}},503],
  [{listData:[{...expense,divvyid:other}]},503],
  [{listData:[expense,expense],count:2},503],
  [{listData:[null]},503]
]) test('list failure is explicit '+JSON.stringify(opts).slice(0,100),async()=>{
  setup(opts);const res=await listRead();assert.equal(res.status,status);cache(res);
  assert.equal((await res.json()).expenses,undefined);
});
test('known missing-column fallback stays exact and group-scoped',async()=>{
  const state=setup({missingColumn:true,listData:[{id:expenseId,divvy_id:group,amount:2,locked:false}]});
  const res=await listRead();assert.equal(res.status,200);
  assert.deepEqual(state.queries[2].filters,[['divvy_id',group]]);assert.equal(state.queries[2].options.count,'exact');
});
test('empty exact list is successful',async()=>{
  setup({listData:[],count:0});const res=await listRead();assert.equal(res.status,200);assert.deepEqual((await res.json()).expenses,[]);
});
test('legacy routes never claim success with or without synthetic service key',async()=>{
  const old=process.env.SUPABASE_SERVICE_ROLE_KEY;
  try {
    for (const key of [undefined,'fake-local-only']) {
      if (key===undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY; else process.env.SUPABASE_SERVICE_ROLE_KEY=key;
      for (const module of [legacy,unlock]) for (const method of ['GET','POST','PUT','PATCH','DELETE']) {
        const res=await module[method]();assert.equal(res.status,501);cache(res);assert.equal((await res.json()).ok,false);
      }
    }
  } finally {if (old===undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY; else process.env.SUPABASE_SERVICE_ROLE_KEY=old;}
});
test('existing delete contract separately verifies scoped unlocked row',async()=>{
  const state=setup();const res=await request(DELETE,{method:'DELETE'});
  assert.equal(res.status,200);cache(res,'private, no-store');
  assert.deepEqual(state.queries[0].filters,[['id',expenseId],['divvyid',group],['locked',false]]);
  setup({deleteData:null});assert.equal((await request(DELETE,{method:'DELETE'})).status,404);
  setup({deleteError:{code:'XX000'}});assert.equal((await request(DELETE,{method:'DELETE'})).status,500);
});

test('list unauthenticated preserves the public code and no-store',async()=>{
  setup({signedIn:false});const res=await listRead();assert.equal(res.status,401);cache(res);
  assert.equal((await res.json()).code,'UNAUTHENTICATED');
});
test('creation validates exact receipt before success; uncertain responses do not trigger an automatic retry',async()=>{
  const body=JSON.stringify({amount:'2',date:'2026-12-25',category:'food',description:'create',splits:[{userid:actor,amountCents:200}]});
  const key='25500000-0000-0000-0000-000000000123';
  for(const bad of [null,{},[],{...receipt,id:'not-uuid'},{...receipt,divvyid:other},
    {...receipt,paidbyuserid:participant},{...receipt,amount:2.01},{...receipt,date:'2026-12-24'},
    {...receipt,category:'wrong'},{...receipt,description:'wrong'}]) {
    const state=setup({writeData:bad});
    const res=await create(new Request('https://example.test',{method:'POST',body,headers:{'Idempotency-Key':key}}),context);
    assert.equal(res.status,503);cache(res);assert.equal((await res.json()).ok,false);
    assert.equal(state.calls.length,1);assert.equal(state.calls[0][0],'divvy_create_expense_once');
    assert.equal(state.calls[0][1].p_request,key);
  }
});
test('editing receipt amount and explicitly changed fields must agree, independently of its valid revision',async()=>{
  for(const bad of [{...receipt,amount:'2.01'},{...receipt,paidbyuserid:participant},
    {...receipt,date:'2026-12-24'},{...receipt,category:'wrong'},{...receipt,description:'wrong'}]) {
    const state=setup({writeData:bad});
    const res=await request(PUT,{body:{amount:'2',paidByUserId:actor,date:'2026-12-25',category:'food',description:'create',
      splits:[{userid:actor,amountCents:200}]}});
    assert.equal(res.status,503);cache(res);
    assert.equal(state.calls.length,1);
  }
});

test('inclusive civil end filters use the next day, including leap day and max supported date',async()=>{
  for(const [to,next] of [['2024-02-29','2024-03-01'],['2026-12-31','2027-01-01'],['9999-12-31','10000-01-01']]){
    const state=setup();
    const result=await listRead('?to='+to);
    assert.equal(result.status,200);
    assert.deepEqual(state.queries[1].filters,[['divvyid',group],['lt','date',next]]);
  }
});
