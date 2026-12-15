import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import test from 'node:test';
const hook=registerHooks({ resolve(s,c,n) {
  if(s==='next/server')return n('next/server.js',c);
  if(s==='@/app/api/_utils/supabase')return n('data:text/javascript,export const requireUser=async()=>globalThis.requestFixture;',c);
  if(s==='@/app/api/_utils/divvy')return n('data:text/javascript,export const requireMemberOrCreator=async()=>({ok:true,isAdmin:globalThis.requestAdmin});export const tryQuery=async(work)=>{const r=await work();return {ok:!r.error,data:r.data};};',c);
  return n(s,c);
}});
const {GET}=await import('../app/api/groups/[divvyId]/requests/route.ts');
hook.deregister();
const group='fixture-group', request = () => GET(new Request('https://example.test/requests'), {params:Promise.resolve({divvyId:group})});
function setup(firstError=null, admin=true) {
  globalThis.requestAdmin=admin;
  const queries=[];
  globalThis.requestFixture={user:{id:'fixture-user'},supabase:{from(table){
    assert.equal(table,'divvy_requests');
    const ordered=[];
    const q={select:()=>q,limit:()=>q,eq:(field,value)=>{assert.deepEqual([field,value],['divvyid',group]);return q;},
      order:(col)=>{ordered.push(col);return q;},
      then(resolve){
        if(!ordered.length)return Promise.resolve({data:[],error:null}).then(resolve);
        queries.push(ordered);
        return Promise.resolve(queries.length===1&&firstError?{data:null,error:firstError}:{data:[{id:'fixture-request'}],error:null}).then(resolve);
      }};
    return q;
  }}};
  return queries;
}
test('lê a tabela canônica com apenas a coluna de data disponível',async()=>{
 const queries=setup();
 const result=await request();assert.equal(result.status,200);
 assert.deepEqual((await result.json()).requests,[{id:'fixture-request'}]);
 assert.deepEqual(queries,[['createdat','id']]);
});
test('só tenta a data legada se a coluna não existir; não consulta para não administradores',async()=>{
 const queries=setup({code:'42703',message:'missing'});
 assert.equal((await request()).status,200);
 assert.deepEqual(queries,[['createdat','id'],['created_at','id']]);
 const denied=setup({code:'42501',message:'denied'});
 assert.equal((await request()).status,500);
 assert.equal(denied.length,1);
 const member=setup(null,false);
 assert.equal((await request()).status,403);
 assert.deepEqual(member,[]);
});
