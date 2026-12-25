import assert from 'node:assert/strict';
import test from 'node:test';
import { registerHooks } from 'node:module';
const root=new URL('../',import.meta.url);
const hook=registerHooks({resolve(s,c,next) {
  if(s==='@/lib/supabase/server')return next('data:text/javascript,export const expenseClient=async()=>globalThis.legacyFixture',c);
  if(s==='next/server')return next('next/server.js',c);
  if(s.startsWith('@/'))return next(new URL(s.slice(2)+'.ts',root).href,c);
  if(s.startsWith('./')&&!s.endsWith('.ts')&&(c.parentURL?.startsWith(root.href+'lib/')||c.parentURL?.startsWith(root.href+'app/api/_utils/')))return next(s+'.ts',c);
  return next(s,c);
}});
const list=await import('../app/api/groups/[divvyId]/payments/route.ts');
const detail=await import('../app/api/groups/[divvyId]/payments/[paymentId]/route.ts');
hook.deregister();
const group='11111111-1111-1111-1111-111111111111',user='22222222-2222-2222-2222-222222222222',recipient='33333333-3333-3333-3333-333333333333',id='44444444-4444-4444-4444-444444444444';
const row={id,divvyid:group,createdby:null,from_userid:user,to_userid:recipient,amount_cents:-50,currency:'BRL',paid_at:'2026-12-14T00:00:00Z',note:null,createdat:'2026-12-14T00:00:00Z'};
function fixture({signedIn=true,membership={divvy_id:group,user_id:user},response={data:[row],count:1,error:null}}={}) {
  const calls=[];
  globalThis.legacyFixture={
    auth:{getUser:async()=>({data:{user:signedIn?{id:user}:null}})},
    from(table){const steps=[],q={};calls.push({table,steps});
      for(const m of ['select','eq','gte','lte','order','limit'])q[m]=(...args)=>{steps.push([m,...args]);return q;};
      q.then=ok=>ok(response);
      q.maybeSingle=async()=>table==='divvy_members'?{data:membership,error:null}:response;
      return q;
    }
  };
  return calls;
}
const req=(query='')=>new Request('https://example.test/payments'+query);
const ctx={params:Promise.resolve({divvyId:group,paymentId:id})};
test('legacy read is exact and preserves signed amount; no probe/fallback on error',async()=>{
 const calls=fixture();
 const r=await list.GET(req('?from=2026-12-01&to=2026-12-31'),ctx);
 assert.equal(r.status,200);assert.equal((await r.json()).payments[0].amount_cents,-50);
 assert.deepEqual(calls.map(c=>c.table),['divvy_members','payments']);
 assert.ok(calls[1].steps.some(s=>s.join(',')==='eq,divvyid,'+group));
 assert.ok(calls[1].steps.some(s=>s[0]==='select'&&s[2].count==='exact'));
 fixture({response:{data:[],count:0,error:null}});
 assert.deepEqual((await (await list.GET(req(),ctx)).json()).payments,[]);
 for(const response of [{data:null,count:null,error:{code:'42P01',message:'private table name'}},{data:[],count:2,error:null},
  {data:[{...row,divvyid:recipient}],count:1,error:null},{data:[row,row],count:2,error:null},
  {data:[{...row,amount_cents:null}],count:1,error:null}]) {
   const c=fixture({response});
   const fail=await list.GET(req(),ctx);assert.equal(fail.status,503);assert.match(fail.headers.get('cache-control'),/no-store/);
   assert.doesNotMatch(await fail.text(),/private table name/);
   assert.equal(c.length,2);
 }
});
test('legacy GET detail distinguishes genuine absence, malformed ID/row, and provider failure',async()=>{
 const calls=fixture({response:{data:row,error:null}});
 assert.equal((await detail.GET(req(),ctx)).status,200);
 assert.ok(calls[1].steps.some(s=>s.join(',')==='eq,id,'+id));
 assert.ok(calls[1].steps.some(s=>s.join(',')==='eq,divvyid,'+group));
 for(const [response,status] of [[{data:null,error:null},404],[{data:null,error:{message:'private'}},503],
  [{data:{...row,id:recipient},error:null},503],[{data:{...row,divvyid:recipient},error:null},503]]) {
   fixture({response});
   const r=await detail.GET(req(),ctx);assert.equal(r.status,status);assert.doesNotMatch(await r.text(),/private/);
 }
 fixture();
 assert.equal((await detail.GET(req(),{params:Promise.resolve({divvyId:group,paymentId:'wrong'})})).status,400);
});
test('former/no-session actor cannot read; deprecated writes never touch provider and return explicit 501',async()=>{
 for(const handler of [list.GET,detail.GET]) {
   let calls=fixture({signedIn:false});
   assert.equal((await handler(req(),ctx)).status,401);assert.equal(calls.length,0);
   calls=fixture({membership:null});
   assert.equal((await handler(req(),ctx)).status,403);assert.equal(calls.length,1);
   calls=fixture({membership:{divvy_id:group,user_id:recipient}});
   assert.equal((await handler(req(),ctx)).status,503);assert.equal(calls.length,1);
 }
 const calls=fixture({signedIn:false});
 for(const handler of [list.POST,detail.DELETE]) {
   const response=await handler(req(),ctx);assert.equal(response.status,501);assert.match(response.headers.get('cache-control'),/no-store/);
   assert.equal((await response.json()).ok,false);
 }
 assert.equal(calls.length,0);
});
