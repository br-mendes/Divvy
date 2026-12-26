import { registerHooks } from 'node:module';
import assert from 'node:assert/strict';
import test from 'node:test';
import { makeHistoryCursor, parseHistoryFilter, historyAfter } from '../lib/settlementHistory.ts';
const root = new URL('../',import.meta.url);
const hooks=registerHooks({
 resolve(s,c,next){
  if(s==='@/app/api/_utils/settlements')return next(new URL('app/api/_utils/settlements.ts',root).href,c);
  if (s.startsWith('./') && !s.endsWith('.ts') && c.parentURL?.startsWith(root.href+'lib/')) return next(s+'.ts',c);
  if(s==='@/lib/supabase/server')return next('data:text/javascript,export const expenseClient=async()=>globalThis.historyFixture',c);
  if(s==='@/lib/recurrence')return next('data:text/javascript,export const calendarDate=v=>typeof v==="string";export const todayInBrasilia=()=>"2026-12-14";export const uuid=v=>typeof v==="string" && /^[a-f0-9-]{36}$/i.test(v)',c);
  if(s==='next/server')return next('next/server.js',c);
  if(s.startsWith('@/lib/'))return next(new URL(s.slice(2)+'.ts',root).href,c);
  return next(s,c);
 },
});
const { GET, POST, PATCH }=await import('../app/api/groups/[divvyId]/settlements/payments/route.ts');
hooks.deregister();
const group='11111111-1111-1111-1111-111111111111', user='22222222-2222-2222-2222-222222222222';
const time='2026-12-14T17:21:24.123456+00:00';
const id=i=>'33333333-3333-3333-3333-'+String(i).padStart(12,'0');
const first={created_at:time,id:id(1)};
const payer='77777777-7777-7777-7777-777777777777', recipient='88888888-8888-8888-8888-888888888888';
const requestId='44444444-4444-4444-4444-444444444444';
const row=(i=1,extra={})=>({id:id(i),group_id:group,from_user_id:user,to_user_id:recipient,status:'pending',amount_cents:100,paid_on:'2026-12-14',created_at:time,decided_at:null,decided_by:null,request_id:requestId,...extra});
function fixture({member=true, signedIn=true, rows=[],forced,insertResult,updateResult,priorResult}={}){
 const calls=[];
 process.env.DIVVY_SETTLEMENT_LEDGER_ENABLED='1';
 globalThis.historyFixture={
  auth:{getUser:async()=>({data:{user:signedIn?{id:user}:null}})},
  from(table){
   const c={table,steps:[]},q={};calls.push(c);
   for(const m of ['select','eq','order','limit','or','insert','update'])q[m]=(...args)=>{c.steps.push([m,...args]);return q;};
   q.maybeSingle=async()=>table==='divvy_members'?{data:member===true?{user_id:user,divvy_id:group}:member||null,error:null}:c.steps.some(s=>s[0]==='update')?updateResult:priorResult;
   q.single=async()=>insertResult;
   q.then=resolve=>{
    let filtered=rows;
    for(const [m,key,value] of c.steps)if(m==='eq')filtered=filtered.filter(x=>x[key]===value);
    const clause=c.steps.find(x=>x[0]==='or')?.[1];
    if(clause){
     const match=/^created_at\.lt\.(.+),and\(created_at\.eq\.(.+),id\.gt\.(.+)\)$/.exec(clause);
     assert(match && match[1]===match[2]);
     filtered=filtered.filter(x=>x.created_at<match[1]||x.created_at===match[1]&&x.id>match[3]);
    }
    const limit=c.steps.find(x=>x[0]==='limit')[1];
    resolve(forced??{data:filtered.slice(0,limit),error:null,count:filtered.length});
   };
   return q;
  }
 };
 return calls;
}
const request=(q='')=>GET(new Request('https://example.test/payments'+q),{params:Promise.resolve({divvyId:group})});

test('cursor conserva microssegundos; filtro e cursor inválidos são recusados',()=>{
 const cursor=makeHistoryCursor(first);
 const result=parseHistoryFilter(new URLSearchParams({view:'awaiting_me',after:cursor}));
 assert.deepEqual(result,{view:'awaiting_me',cursor:first});
 assert.equal(historyAfter(first),`created_at.lt.${time},and(created_at.eq.${time},id.gt.${id(1)})`);
 for(const q of ['view=other','view=all&view=confirmed','after=%3B','after=a','after=','view=constructor']) assert.equal(parseHistoryFilter(new URLSearchParams(q)),null);
 assert.equal(makeHistoryCursor({created_at:time+',invalid',id:id(1)}),null);
});
test('pagina empates sem repetir registros e encontra uma pendência antiga própria',async()=>{
 const records=Array.from({length:60},(_,i)=>row(i+1,i<52?{status:'confirmed',decided_at:time,decided_by:recipient}:i===57?{from_user_id:payer,to_user_id:user}:{}));
 records.push(row(99,{group_id:'another-group',from_user_id:payer,to_user_id:user}));
 const calls=fixture({rows:records});
 const p1=await request(), j1=await p1.json();
 assert.match(p1.headers.get('cache-control'),/private, no-store/);
 assert.equal(j1.records.length,25);
 const p2=await request('?after='+j1.nextCursor), j2=await p2.json();
 assert.equal(j2.records[0].id,id(26));
 assert.equal(j2.records.length,25);
 const p3=await request('?after='+j2.nextCursor), j3=await p3.json();
 assert.equal(j3.records[0].id,id(51));
 assert.equal(j3.records.length,10);
 assert.equal(j3.nextCursor,null);
 assert.equal(new Set([...j1.records,...j2.records,...j3.records].map(x=>x.id)).size,60);
 const own=await request('?view=awaiting_me');
 assert.deepEqual((await own.json()).records.map(x=>x.id),[id(58)]);
 assert.ok(calls.every(c=>c.table!=='divvy_settlement_payments'||c.steps.some(x=>x.join(',')==='eq,group_id,'+group)));
});
test('não consulta registros sem sessão, sem vínculo ou com filtro inválido',async()=>{
 const anon=fixture({signedIn:false});
 assert.equal((await request()).status,401);
 assert.equal(anon.length,0);
 const outside=fixture({member:false});
 assert.equal((await request()).status,403);
 assert.deepEqual(outside.map(c=>c.table),['divvy_members']);
 const invalid=fixture();
 assert.equal((await request('?after=whatever')).status,400);
 assert.deepEqual(invalid.map(c=>c.table),['divvy_members']);
});

const write=(method,body)=>({request:new Request('https://example.test/payments',{method,body:JSON.stringify(body)}),ctx:{params:Promise.resolve({divvyId:group})}});
const createBody={actorId:user,recipient,requestId,amount:'1.00',paidOn:'2026-12-14'};
const callPost=body=>{const {request,ctx}=write('POST',body);return POST(request,ctx);};
const callPatch=body=>{const {request,ctx}=write('PATCH',body);return PATCH(request,ctx);};

test('count exact: truncamentos, escopo ou forma inválidos não viram página vazia/parcial',async()=>{
 for (const forced of [{data:[],count:null},{data:[],count:1},{data:[row()],count:26},
  {data:[row(),row()],count:2},{data:[row(1,{group_id:payer})],count:1},{data:[row(1,{amount_cents:null})],count:1},
  {data:[row(1,{from_user_id:recipient})],count:1},{data:[row(1,{decided_by:user})],count:1},
  {data:[row(2),row(1)],count:2},{data:[row(1,{created_at:'broken'})],count:1}]) {
   fixture({forced:{...forced,error:null}});
   const r=await request();
   assert.equal(r.status,503);
   assert.match(r.headers.get('cache-control'),/no-store/);
   assert.equal((await r.json()).ok,false);
 }
 fixture({forced:{data:[row()],error:null,count:1}});
 assert.equal((await request('?view=awaiting_me')).status,503);
 fixture({forced:{data:[row()],error:null,count:1}});
 assert.equal((await request('?after='+makeHistoryCursor(row()))).status,503);
 fixture({forced:{data:[],error:null,count:0}});
 assert.deepEqual((await (await request()).json()).records,[]);
});
test('POST só confirma 201 com recibo exato do grupo, ator, tentativa, valores e estado pendente',async()=>{
 const calls=fixture({insertResult:{data:row(),error:null}});
 const response=await callPost(createBody),body=await response.json();
 assert.equal(response.status,201);
 assert.equal(body.requestId,requestId);
 assert.equal(body.groupId,group);
 assert.equal(body.currentUser,user);
 assert.equal(body.record.id,id(1));
 assert.equal('request_id' in body.record,false);
 assert.deepEqual(calls[1].steps.find(s=>s[0]==='insert')[1],{group_id:group,to_user_id:recipient,amount_cents:100,paid_on:createBody.paidOn,request_id:requestId});
 for (const data of [null,{...row(),group_id:payer},{...row(),request_id:id(2)},{...row(),from_user_id:payer},
  {...row(),to_user_id:payer},{...row(),amount_cents:101},{...row(),paid_on:'2026-12-13'},{...row(),status:'confirmed',decided_at:time,decided_by:recipient}]) {
    fixture({insertResult:{data,error:null}});
    assert.equal((await callPost(createBody)).status,503);
 }
 const wrong=fixture();
 assert.equal((await callPost({...createBody,actorId:payer})).status,403);
 assert.equal(wrong.length,1);
 fixture({member:{user_id:payer,divvy_id:group}});
 assert.equal((await callPost(createBody)).status,503);
});
test('conflito de tentativa faz somente leitura escopada; replay terminal válido é 200, nunca nova gravação', async()=>{
 const terminal=row(1,{status:'confirmed',decided_by:recipient,decided_at:time});
 const calls=fixture({insertResult:{data:null,error:{code:'23505'}},priorResult:{data:terminal,error:null}});
 const r=await callPost(createBody);
 assert.equal(r.status,200);
 assert.equal((await r.json()).record.status,'confirmed');
 const writes=calls.flatMap(c=>c.steps).filter(step=>step[0]==='insert');
 assert.equal(writes.length,1);
 for(const [col,value] of [['group_id',group],['from_user_id',user],['request_id',requestId]]) {
   assert.ok(calls[2].steps.some(s=>s.join(',')===['eq',col,value].join(',')));
 }
 for(const [data,expected] of [[null,409],[row(1,{paid_on:'2026-12-13'}),409],[row(1,{request_id:id(7)}),503],[row(1,{from_user_id:payer}),503]]) {
   fixture({insertResult:{data:null,error:{code:'23505'}},priorResult:{data,error:null}});
   assert.equal((await callPost(createBody)).status,expected);
 }
 const failed=fixture({insertResult:{data:null,error:{code:'XX000',message:'private'}}});
 const error=await callPost(createBody);
 assert.equal(error.status,503);assert.doesNotMatch(await error.text(),/private/);assert.equal(failed.length,2);
});
test('GET da tentativa distingue ausência válida de recibo errado sem gravar',async()=>{
 const calls=fixture({priorResult:{data:row(),error:null}});
 const r=await request('?requestId='+requestId);
 assert.equal(r.status,200);assert.equal((await r.json()).record.id,id(1));
 assert.ok(calls[1].steps.some(s=>s.join(',')==='eq,from_user_id,'+user));
 assert.equal(calls.flatMap(c=>c.steps).filter(s=>s[0]==='insert'||s[0]==='update').length,0);
 fixture({priorResult:{data:null,error:null}});
 assert.equal((await (await request('?requestId='+requestId)).json()).record,null);
 for(const prior of [{data:row(1,{request_id:id(8)}),error:null},{data:row(1,{group_id:payer}),error:null},
   {data:null,error:{code:'42P01'}}]) {
   fixture({priorResult:prior});assert.equal((await request('?requestId='+requestId)).status,503);
 }
 fixture();
 for(const q of ['?requestId=invalid','?requestId='+requestId+'&view=all','?requestId='+requestId+'&requestId='+requestId]) assert.equal((await request(q)).status,400);
});
test('PATCH só confirma decisão efetiva da parte correta e exige recibo terminal exato',async()=>{
 const confirmed=row(1,{from_user_id:payer,to_user_id:user,status:'confirmed',decided_at:time,decided_by:user});
 const expected={actorId:user,id:id(1),status:'confirmed'};
 const calls=fixture({updateResult:{data:confirmed,error:null}});
 const r=await callPatch(expected);assert.equal(r.status,200);
 const payload=await r.json();assert.equal(payload.record.status,'confirmed');assert.equal(payload.currentUser,user);
 assert.ok(calls[1].steps.some(s=>s.join(',')==='eq,to_user_id,'+user));
 assert.ok(calls[1].steps.some(s=>s.join(',')==='eq,status,pending'));
 assert.ok(calls[1].steps.some(s=>s.join(',')==='eq,group_id,'+group));
 const withdrew=fixture({updateResult:{data:row(1,{status:'withdrawn',decided_at:time,decided_by:user}),error:null}});
 assert.equal((await callPatch({...expected,status:'withdrawn'})).status,200);
 assert.ok(withdrew[1].steps.some(s=>s.join(',')==='eq,from_user_id,'+user));
 for(const [data,expectedStatus] of [[null,409],[row(),503],[{...confirmed,id:id(2)},503],
   [{...confirmed,group_id:payer},503],[{...confirmed,decided_by:payer},503],[{...confirmed,to_user_id:recipient,decided_by:recipient},503]]) {
   fixture({updateResult:{data,error:null}});assert.equal((await callPatch(expected)).status,expectedStatus);
 }
 fixture({updateResult:{data:null,error:{code:'55P03'}}});
 assert.equal((await callPatch(expected)).status,409);
});
