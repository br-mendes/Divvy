import { registerHooks } from 'node:module';
import assert from 'node:assert/strict';
import test from 'node:test';
import { makeHistoryCursor, parseHistoryFilter, historyAfter } from '../lib/settlementHistory.ts';
const root = new URL('../',import.meta.url);
const hooks=registerHooks({
 resolve(s,c,next){
  if(s==='@/app/api/_utils/expenses')return next('data:text/javascript,export const failure=(status,message)=>Response.json({ok:false,message},{status})',c);
  if(s==='@/lib/supabase/server')return next('data:text/javascript,export const expenseClient=async()=>globalThis.historyFixture',c);
  if(s==='@/lib/recurrence')return next('data:text/javascript,export const calendarDate=()=>true;export const todayInBrasilia=()=>"2026-12-14";export const uuid=()=>true',c);
  if(s==='next/server')return next('next/server.js',c);
  if(s.startsWith('@/lib/'))return next(new URL(s.slice(2)+'.ts',root).href,c);
  return next(s,c);
 },
});
const { GET }=await import('../app/api/groups/[divvyId]/settlements/payments/route.ts');
hooks.deregister();
const group='11111111-1111-1111-1111-111111111111', user='22222222-2222-2222-2222-222222222222';
const time='2026-12-14T17:21:24.123456+00:00';
const id=i=>'33333333-3333-3333-3333-'+String(i).padStart(12,'0');
const first={created_at:time,id:id(1)};
function fixture({member=true, signedIn=true, rows=[]}={}){
 const calls=[];
 process.env.DIVVY_SETTLEMENT_LEDGER_ENABLED='1';
 globalThis.historyFixture={
  auth:{getUser:async()=>({data:{user:signedIn?{id:user}:null}})},
  from(table){
   const c={table,steps:[]},q={};calls.push(c);
   for(const m of ['select','eq','order','limit','or'])q[m]=(...args)=>{c.steps.push([m,...args]);return q;};
   q.maybeSingle=async()=>({data:member?{user_id:user}:null,error:null});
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
    resolve({data:filtered.slice(0,limit),error:null});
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
 const records=Array.from({length:60},(_,i)=>({id:id(i+1),created_at:time,group_id:group,status:i<52?'confirmed':'pending',to_user_id:i===57?user:'another'}));
 records.push({id:id(99),created_at:time,group_id:'another-group',status:'pending',to_user_id:user});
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
