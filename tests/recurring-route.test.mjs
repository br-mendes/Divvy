import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import test from 'node:test';

const hooks=registerHooks({resolve(s,c,n){
  if(s==='next/server') return n('data:text/javascript,export const NextResponse=Response',c);
  if(s==='@/lib/supabase/server') return n('data:text/javascript,export const expenseClient=async()=>globalThis.recurringFixture',c);
  if(s.startsWith('@/lib/')) return n(fileURLToPath(new URL('../'+s.slice(2)+'.ts',import.meta.url)),c);
  if(s.startsWith('./') && !s.endsWith('.ts')) return n(s+'.ts',c);
  return n(s,c);
}});
const {GET,POST,PATCH}=await import('../app/api/groups/[divvyId]/expenses/recurring/route.ts');
hooks.deregister();
process.env.DIVVY_RECURRING_ENABLED='1';

const actor='abcdef12-0000-0000-0000-000000000001';
const other='abcdef12-0000-0000-0000-000000000002';
const group='abcdef12-0000-0000-0000-000000000003';
const id='abcdef12-0000-0000-0000-000000000004';
const expenseId='abcdef12-0000-0000-0000-000000000005';
const due='2025-01-31', future='2099-01-31';
const row={id,group_id:group,owner_id:actor,description:'Água',category:'utilities',amount_cents:105,
  participant_ids:[actor,other],frequency:'monthly',every:1,start_on:due,next_on:due,active:true};
const {group_id,owner_id,start_on,...publicRow}=row;
const create={action:'create',description:' Água ',category:'utilities',amount:'1,05',participants:[actor.toUpperCase(),other],
  frequency:'monthly',every:'1',startOn:future,group_id:other,owner_id:other};
const generate={action:'generate',id,due};
const expense={id:expenseId,divvyid:group,paidbyuserid:actor,date:due,amount:1.05,category:'utilities',description:'Água'};
const created={...row,start_on:future,next_on:future};
const result=(data,error=null,count)=>({data,error,count});
function stub(opts={}){
  const calls=[];
  const member=result({divvy_id:group,user_id:actor});
  const selections={list:result([row],null,1),current:result(row),create:result(created),update:result({...row,active:false})};
  globalThis.recurringFixture={
    auth:{getUser:async()=>{
      calls.push({action:'auth'});
      if(opts.authThrows) throw Error('auth offline');
      return {data:{user:opts.user===null?null:{id:opts.user??actor}},error:opts.authError??null};
    }},
    from(table){
      const call={table,steps:[]};
      calls.push(call);
      const q={};
      for (const method of ['select','eq','order','range','insert','update']) {
        q[method]=(...args)=>{call.steps.push([method,...args]);return q;};
      }
      const resolve=()=>{
        if(table==='divvy_members') {
          assert.deepEqual(call.steps,[['select','divvy_id,user_id'],['eq','divvy_id',group],['eq','user_id',actor]]);
          return opts.member??member;
        }
        assert.equal(table,'divvy_expense_schedules');
        const method=call.steps[0][0];
        const mode=method==='insert'?'create':method==='update'?'update':call.steps.some(s=>s[0]==='range')?'list':'current';
        if(opts.throws === mode) throw Error('provider unavailable');
        return opts[mode]??selections[mode];
      };
      q.maybeSingle=async()=>resolve();
      q.single=async()=>resolve();
      q.then=(resolvePromise,reject)=>Promise.resolve().then(resolve).then(resolvePromise,reject);
      return q;
    },
    async rpc(name,args) {
      calls.push({rpc:name,args});
      assert.equal(name,'divvy_run_expense_schedule');
      if(opts.throws==='rpc') throw Error('uncertain');
      return opts.rpc??result(expense);
    },
  };
  return calls;
}
function request(method,body=null,requestedGroup=group){
  const handler={GET,POST,PATCH}[method];
  const req=new Request('https://example.invalid/api/recurring',{method,...(method==='GET'?{}:{body:typeof body==='string'?body:JSON.stringify(body)})});
  return handler(req,{params:Promise.resolve({divvyId:requestedGroup})});
}
const scheduleCalls=calls=>calls.filter(c=>c.table==='divvy_expense_schedules');
const rpcCalls=calls=>calls.filter(c=>c.rpc);
const status=async(method,body,expected,requestedGroup=group)=>{
  const response=await request(method,body,requestedGroup);
  assert.equal(response.status,expected);
  assert.match(response.headers.get('cache-control'),/no-store/);
  const data=await response.json();
  if(expected>=400) {
    assert.equal(data.ok,false);
    assert.equal(typeof data.message,'string');
    assert.ok(data.message.length>0);
    assert.equal(data.schedule,undefined);
    assert.equal(data.schedules,undefined);
    assert.equal(data.expense,undefined);
  }
  return data;
};

test('all methods deny inactive or mismatched membership before reading or mutating rules',async()=>{
  for(const method of ['GET','POST','PATCH']) {
    for(const [opts,expected] of [
      [{user:null},401],[{authError:{status:401}},401],[{authError:{name:'AuthSessionMissingError'}},401],
      [{authError:{status:503}},503],[{user:'bad'},503],[{member:result(null)},403],
      [{member:result({divvy_id:other,user_id:actor})},503],
      [{member:result({divvy_id:group,user_id:other})},503],
      [{member:result(null,{code:'42501'})},403],[{member:result(null,{code:'42P01'})},503],
      [{authThrows:true},503],
    ]) {
      const calls=stub(opts);
      await status(method,create,expected);
      assert.equal(scheduleCalls(calls).length+rpcCalls(calls).length,0);
    }
    let calls=stub();
    await status(method,create,400,'bad');
    assert.equal(calls.length,0);
    process.env.DIVVY_RECURRING_ENABLED='0';
    try {
      calls=stub();
      await status(method,create,404);
      assert.equal(calls.length,0);
    } finally {process.env.DIVVY_RECURRING_ENABLED='1';}
  }
});

test('GET applies owner and group scope, exact count and inclusive 100/+1 cap',async()=>{
  const calls=stub();
  const body=await status('GET',null,200,group.toUpperCase());
  assert.deepEqual(body.schedules,[publicRow]);
  assert.equal(body.truncated,false);
  assert.match(body.today,/^\d{4}-\d{2}-\d{2}$/);
  const [query]=scheduleCalls(calls);
  assert.deepEqual(query.steps.slice(1),[['eq','group_id',group],['eq','owner_id',actor],['order','active',{ascending:false}],['order','next_on'],['order','id'],['range',0,100]]);
  assert.deepEqual(query.steps[0].slice(2),[{count:'exact'}]);
  assert.match(query.steps[0][1],/group_id,owner_id/);
  for(const [length,total] of [[0,0],[100,100],[101,101],[101,1000]]){
    const rows=Array.from({length},(_,i)=>({...row,id:'abcdef12-0000-0000-0000-'+String(i).padStart(12,'0')}));
    stub({list:result(rows,null,total)});
    const data=await status('GET',null,200);
    assert.equal(data.schedules.length,Math.min(length,100));
    assert.equal(data.truncated,total>100);
  }
});

test('GET fails closed on truncated transport, malformed/foreign/duplicate rows, including extra sentinel',async()=>{
  for(const data of [
    result([row],null,null),result([row],null,2),result([row],null,0),result([row],null,-1),
    result([row],null,1.1),result([row],null,Number.MAX_SAFE_INTEGER+1),result(null,null,0),
    result([row,row],null,2),result([row,{...row,id:id.toUpperCase()}],null,2),
    ...[
      null,[],{...row,id:'invalid'},{...row,group_id:other},{...row,owner_id:other},
      {...row,start_on:null},{...row,start_on:'2025-02-01'},{...row,next_on:'2025-02-31'},
      {...row,description:' '},{...row,description:'x'.repeat(201)},
      {...row,category:' '},{...row,category:'x'.repeat(101)},
      {...row,amount_cents:1000000000000},{...row,amount_cents:'105'},{...row,amount_cents:0},
      {...row,participant_ids:[]},{...row,participant_ids:[actor,actor.toUpperCase()]},
      {...row,participant_ids:[actor.toUpperCase()]},
      {...row,participant_ids:Array.from({length:101},(_,i)=>'abcdef12-0000-0000-0000-'+String(i).padStart(12,'0'))},
      {...row,frequency:'never'},{...row,every:0},{...row,active:'true'},
    ].map(invalid=>result([invalid],null,1)),
    result([...Array.from({length:100},(_,i)=>({...row,id:'abcdef12-0000-0000-0000-'+String(i).padStart(12,'0')})),{...row,owner_id:other}],null,101),
  ]){
    stub({list:data});
    await status('GET',null,503);
  }
  stub({throws:'list'});
  await status('GET',null,503);
  stub({list:result([{...row,category:'Categoria anterior'}],null,1)});
  assert.equal((await status('GET',null,200)).schedules[0].category,'Categoria anterior');
});

test('POST create sends only parsed group-scoped fields and requires exact receipt',async()=>{
  const calls=stub();
  const data=await status('POST',create,201);
  assert.deepEqual(data.schedule,{...publicRow,next_on:future});
  const [query]=scheduleCalls(calls);
  assert.deepEqual(query.steps[0],['insert',{group_id:group,description:'Água',frequency:'monthly',category:'utilities',every:1,
    amount_cents:105,participant_ids:[actor,other],start_on:future}]);
  assert.equal(scheduleCalls(calls).length,1);
  for(const invalid of [
    null,{},[],{...created,id:'bad'},{...created,group_id:other},{...created,owner_id:other},
    {...created,start_on:'2099-01-30'},{...created,next_on:'2099-02-01'},
    {...created,description:'Outra'},{...created,category:'other'},
    {...created,amount_cents:106},{...created,frequency:'weekly'},{...created,every:2},
    {...created,active:false},{...created,participant_ids:[actor]},{...created,participant_ids:[actor,group]},
  ]) {
    const calls=stub({create:result(invalid)});
    await status('POST',create,503);
    assert.equal(scheduleCalls(calls).length,1);
  }
  stub({throws:'create'});
  await status('POST',create,503);
  for(const invalid of [null,[],'{','null',{action:'wrong'},{...create,startOn:due},{...create,amount:'0'},{...create,participants:[actor,actor.toUpperCase()]}]){
    const calls=stub();
    await status('POST',invalid,400);
    assert.equal(scheduleCalls(calls).length,0);
  }
});

test('PATCH changes only requested rule of current actor and rejects false or missing confirmation',async()=>{
  const calls=stub();
  assert.deepEqual((await status('PATCH',{id:id.toUpperCase(),active:false},200)).schedule,{...publicRow,active:false});
  const [query]=scheduleCalls(calls);
  assert.deepEqual(query.steps.slice(0,4),[['update',{active:false}],['eq','id',id],['eq','group_id',group],['eq','owner_id',actor]]);
  for(const invalid of [
    {id:'bad',active:false},{id,active:'false'},{id},null,[],
  ]){
    const calls=stub();
    await status('PATCH',invalid,400);
    assert.equal(scheduleCalls(calls).length,0);
  }
  stub({update:result(null)});
  await status('PATCH',{id,active:false},404);
  for(const invalid of [
    {},{...row,active:false,id:other},{...row,active:false,group_id:other},
    {...row,active:false,owner_id:other},row,{...row,active:false,amount_cents:null},
  ]){
    const calls=stub({update:result(invalid)});
    await status('PATCH',{id,active:false},503);
    assert.equal(scheduleCalls(calls).length,1);
  }
  stub({throws:'update'});
  await status('PATCH',{id,active:true},503);
  stub({update:result(row)});
  await status('PATCH',{id,active:true},200);
});

test('POST generate verifies own exact rule and due; matches persisted expense scope, amount, date and metadata',async()=>{
  const calls=stub();
  const data=await status('POST',{...generate,id:id.toUpperCase()},201);
  assert.deepEqual(data.expense,expense);
  assert.deepEqual(scheduleCalls(calls)[0].steps.slice(1),[['eq','group_id',group],['eq','owner_id',actor],['eq','id',id]]);
  assert.deepEqual(rpcCalls(calls),[{rpc:'divvy_run_expense_schedule',args:{p_group:group,p_schedule:id,p_due:due}}]);
  for(const input of [{...generate,id:'bad'},{...generate,due:'2025-02-31'},{...generate,due:null}]){
    const calls=stub();
    await status('POST',input,400);
    assert.equal(scheduleCalls(calls).length+rpcCalls(calls).length,0);
  }
  for(const [lookup,input,expected] of [
    [result(null),generate,404],[result({...row,owner_id:other}),generate,503],
    [result({...row,id:other}),generate,503],[result({...row,group_id:other}),generate,503],
    [result({...row,active:false}),generate,409],[result({...row,next_on:'2025-02-28'}),generate,409],
    [result({...row,next_on:future}),{...generate,due:future},409],
  ]){
    const calls=stub({current:lookup});
    await status('POST',input,expected);
    assert.equal(rpcCalls(calls).length,0);
  }
  for(const invalid of [
    null,[],{...expense,id:'bad'},{...expense,divvyid:other},{...expense,paidbyuserid:other},
    {...expense,date:'2025-01-30'},{...expense,amount:'1.06'},{...expense,amount:1.051},
    {...expense,category:'other'},{...expense,description:'Outra'},{id:expenseId,divvyid:group,date:due},
  ]) {
    const calls=stub({rpc:result(invalid)});
    await status('POST',generate,503);
    assert.equal(rpcCalls(calls).length,1);
  }
  stub({rpc:result({...expense,amount:'1.05',extra:'não publicar'})});
  assert.deepEqual((await status('POST',generate,201)).expense,{...expense,amount:'1.05'});
  const throwing=stub({throws:'rpc'});
  await status('POST',generate,503);
  assert.equal(rpcCalls(throwing).length,1);
});

test('existing DB error contracts survive receipt validation, including NOWAIT archive conflict',async()=>{
  for(const [code,expected] of [
    ['42501',403],['55P03',409],['P0002',404],['P0001',409],['22023',400],['23514',400],
    ['42P01',503],['PGRST202',503],['PGRST205',503],['other',500],[undefined,500],
  ]) {
    const error=result(null,{code});
    for(const [method,input,opts] of [
      ['GET',null,{list:error}],['POST',create,{create:error}],['PATCH',{id,active:false},{update:error}],
      ['POST',generate,{current:error}],['POST',generate,{rpc:error}],
    ]) {
      const calls=stub(opts);
      await status(method,input,expected);
      if(opts.rpc) assert.equal(rpcCalls(calls).length,1);
      else assert.equal(rpcCalls(calls).length,0);
    }
  }
});
