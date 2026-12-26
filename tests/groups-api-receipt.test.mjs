import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';
const hook=registerHooks({resolve(specifier,context,next){
  if(specifier==='@/lib/supabase/server') return next('data:text/javascript,export const createSupabaseServerClient=async()=>globalThis.groupApiFixture;',context);
  if(specifier==='next/server') return next('next/server.js',context);
  return next(specifier,context);
}});
const {GET,POST}=await import('../app/api/groups/route.ts');
hook.deregister();
const actor='00000000-0000-0000-0000-000000000001';
const outsider='00000000-0000-0000-0000-000000000002';
const g1='30500000-0000-0000-0000-000000000001';
const g2='30500000-0000-0000-0000-000000000002';
const g3='30500000-0000-0000-0000-000000000003';
const group={id:g1,creatorid:actor,name:'Novo',type:'trip',description:null,isarchived:false,endedat:null};
const memberships=[{divvy_id:g1,user_id:actor},{divvy_id:g2,user_id:actor}];
const groups=[group,{...group,id:g2,creatorid:outsider}];
function setup({user=actor,authError=null,memRows=memberships,memCount=2,memError=null,groupRows=groups,
 groupCount=2,groupError=null,receipt=group,insertError=null,throwWrite=false}={}){
  const queries=[];
  globalThis.groupApiFixture={
    auth:{getUser:async()=>({data:{user:user?{id:user}:null},error:authError})},
    from(table){
      const state={table};queries.push(state);
      const q={select:(s,opts)=>{state.selection=s;state.options=opts;return q;},
        eq:(k,v)=>{state.eq=[k,v];return q;},in:(k,v)=>{state.in=[k,v];return q;},
        order:(k,o)=>{state.order=[k,o];return q;},insert:(value)=>{state.insert=value;return q;},
        then(resolve){return resolve(table==='divvy_members'?{data:memRows,count:memCount,error:memError}:{data:groupRows,count:groupCount,error:groupError});},
        async maybeSingle(){if(throwWrite)throw Error('provider lost response');return {data:receipt,error:insertError};}};
      return q;
    }
  };
  return queries;
}
const post=(body={name:'Novo',type:'trip'})=>POST(new Request('https://example.test/api/groups',{method:'POST',body:typeof body==='string'?body:JSON.stringify(body)}));
const checkCache=(res,expected='no-store')=>assert.equal(res.headers.get('cache-control'),expected);
test('GET/POST reject unsigned or invalid session before queries',async()=>{
  for(const options of [{user:null},{authError:{code:'invalid'}}]){
    const q=setup(options);
    for(const result of [await GET(),await post()]){
      assert.equal(result.status,401);checkCache(result);assert.equal((await result.json()).code,'UNAUTHENTICATED');
    }
    assert.deepEqual(q,[]);
  }
});
test('complete group list uses exact counts, actor membership and exact group scope',async()=>{
  const q=setup();const res=await GET();
  assert.equal(res.status,200);checkCache(res,'private, no-store');assert.deepEqual((await res.json()).groups,groups);
  assert.deepEqual(q[0].eq,['user_id',actor]);assert.deepEqual(q[0].options,{count:'exact'});assert.match(q[0].selection,/user_id/);
  assert.deepEqual(q[1].in,['id',[g1,g2]]);assert.deepEqual(q[1].options,{count:'exact'});
});
test('exact empty membership is the only empty successful list',async()=>{
  const q=setup({memRows:[],memCount:0});const res=await GET();
  assert.equal(res.status,200);assert.deepEqual((await res.json()).groups,[]);assert.equal(q.length,1);
});
for(const options of [
 {memRows:null},{memCount:null},{memCount:3},{memRows:[],memCount:1},{memError:{code:'XX000'}},
 {memRows:[memberships[0],memberships[0]]},{memRows:[memberships[0],{...memberships[1],user_id:outsider}]},
 {memRows:[memberships[0],{...memberships[1],divvy_id:'not-an-id'}]},{memRows:[null,memberships[1]]}
]) test('invalid/partial membership never returns successful groups: '+JSON.stringify(options),async()=>{
  const q=setup(options);const res=await GET();assert.equal(res.status,503);checkCache(res);assert.equal((await res.json()).groups,undefined);assert.equal(q.length,1);
});
for(const options of [
 {groupRows:null},{groupCount:null},{groupCount:3},{groupError:{code:'XX000'}},
 {groupRows:[groups[0]]},{groupRows:[groups[0],groups[0]]},{groupRows:[groups[0],{...groups[1],id:g3}]},
 {groupRows:[groups[0],{...groups[1],name:1}]},{groupRows:[groups[0],null]}
]) test('invalid/partial groups cannot look complete: '+JSON.stringify(options),async()=>{
  setup(options);const res=await GET();assert.equal(res.status,503);checkCache(res);assert.equal((await res.json()).groups,undefined);
});
test('create exact group returns one receipt, and preserves old defaults/aliases',async()=>{
  const q=setup();const res=await post({title:' Novo ',kind:' trip ',creatorid:outsider});
  assert.equal(res.status,201);checkCache(res,'private, no-store');assert.deepEqual((await res.json()).group,group);
  assert.deepEqual(q[0].insert,{name:'Novo',type:'trip',creatorid:actor,description:null});assert.equal(q.length,1);
});
test('fixed configuration is returned and validated only when the feature is active and explicitly supplied',async()=>{
  const old=process.env.DIVVY_RECURRING_RULES_ENABLED;
  try{
    process.env.DIVVY_RECURRING_RULES_ENABLED='1';
    const q=setup({receipt:{...group,description:'descrição',is_fixed:true}});
    const res=await post({name:'Novo',description:' descrição ',is_fixed:true});assert.equal(res.status,201);
    assert.equal(q[0].insert.is_fixed,true);assert.match(q[0].selection,/is_fixed/);
    setup({receipt:{...group,is_fixed:false}});assert.equal((await post({name:'Novo',is_fixed:true})).status,503);
    const invalid=setup();assert.equal((await post({name:'Novo',is_fixed:'yes'})).status,400);assert.equal(invalid.length,0);
    process.env.DIVVY_RECURRING_RULES_ENABLED='0';
    const off=setup();assert.equal((await post({name:'Novo',is_fixed:true})).status,201);
    assert.equal('is_fixed' in off[0].insert,false);assert.doesNotMatch(off[0].selection,/is_fixed/);
  }finally{if(old===undefined)delete process.env.DIVVY_RECURRING_RULES_ENABLED;else process.env.DIVVY_RECURRING_RULES_ENABLED=old;}
});
test('invalid JSON/body/field types never create a default group',async()=>{
  for(const body of ['{',null,[],{name:1},{type:2},{description:[]}]) {
    const q=setup();const res=await post(body);assert.equal(res.status,400);checkCache(res);assert.equal((await res.json()).code,'VALIDATION');assert.equal(q.length,0);
  }
});
for(const options of [
 {receipt:null},{receipt:{...group,id:''}},{receipt:{...group,creatorid:outsider}},
 {receipt:{...group,name:'not requested'}},{receipt:{...group,type:'home'}},{receipt:{...group,description:'foreign'}},
 {receipt:{...group,isarchived:true}},{receipt:{...group,endedat:'2026-12-25'}},
 {insertError:{code:'XX000',message:'private'}},{throwWrite:true}
]) test('ambiguous create has no success receipt and no retry: '+JSON.stringify(options),async()=>{
  const q=setup(options);const res=await post();assert.equal(res.status,503);checkCache(res);assert.equal((await res.json()).group,undefined);assert.equal(q.length,1);
});
