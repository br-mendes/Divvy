import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';
const hook=registerHooks({resolve(s,c,n){
  if(s==='next/server')return n('next/server.js',c);
  if(s==='@/app/api/_utils/supabase')return n('data:text/javascript,export const requireUser=async()=>globalThis.dismissFixture.auth',c);
  if(s==='@/app/api/_utils/divvy')return n('data:text/javascript,export const requireMemberOrCreator=async()=>globalThis.dismissFixture.perm;export const getGroupRow=async()=>globalThis.dismissFixture.group',c);
  return n(s,c);
}});
const {POST}=await import('../app/api/groups/dismiss-archive-suggestion/route.ts');
hook.deregister();
const group='00000000-0000-0000-0000-000000000010';
const request=()=>POST(new Request('https://example.invalid/dismiss',{method:'POST',body:JSON.stringify({divvyId:group})}));
function fixture(responses) {
  const calls=[];
  globalThis.dismissFixture={
    auth:{user:{id:'member'},supabase:{from(table){return {update(payload){const call={table,payload};calls.push(call);const q={eq:(k,v)=>{assert.equal(k,'id');assert.equal(v,group);return q;},select:()=>q,maybeSingle:async()=>responses.shift()};return q;}}}}},
    perm:{ok:true},
    group:{ok:true,shape:{table:'divvies'}}
  };
  return calls;
}
test('zero rows does not confirm dismissal or retry a mutation',async()=>{
  const calls=fixture([{data:null,error:null}]);
  const result=await request();
  assert.equal(result.status,409);
  assert.equal((await result.json()).ok,false);
  assert.equal(calls.length,1);
});
test('success requires exact group and values; uncertain response is not retried',async()=>{
  for(const row of [{id:'wrong',archivesuggested:false,archivesuggestedat:null},{id:group,archivesuggested:true,archivesuggestedat:null},{id:group,archivesuggested:false}]){
    const calls=fixture([{data:row,error:null}]);
    assert.equal((await request()).status,503);
    assert.equal(calls.length,1);
  }
  const row={id:group,archivesuggested:false,archivesuggestedat:null};
  fixture([{data:row,error:null}]);
  assert.deepEqual(await (await request()).json(),{ok:true,group:row});
});
test('only missing schema column permits alternate known payload; lock and unknown errors do not',async()=>{
  const row={id:group,archive_suggested:false,archive_suggested_at:null};
  const calls=fixture([{error:{code:'PGRST204'}},{data:row,error:null}]);
  assert.equal((await request()).status,200);
  assert.deepEqual(calls.map(c=>c.payload),[{archivesuggested:false,archivesuggestedat:null},{archive_suggested:false,archive_suggested_at:null}]);
  for(const [code,status] of [['55P03',409],['42501',403],['unknown',503]]){
    const attempts=fixture([{error:{code}}]);
    assert.equal((await request()).status,status);
    assert.equal(attempts.length,1);
  }
});
