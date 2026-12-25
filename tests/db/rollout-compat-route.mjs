// Only called by the disposable SQL rehearsal. Old route source is read from
// the pinned checkout; the two database envelopes were selected under RLS.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
const [oldPath,beforePath,afterPath,newPath]=process.argv.slice(2);
const oldUrl=pathToFileURL(oldPath+'/').href;
const current=fileURLToPath(new URL('../../',import.meta.url));
const load=(file,old=false)=>import(pathToFileURL(join(old?oldPath:current,file)).href);
const hooks=registerHooks({resolve(specifier,context,next){
  if(specifier==='@/lib/supabase/server') return next('data:text/javascript,export const expenseClient=async()=>globalThis.rolloutDb;export const createSupabaseServerClient=expenseClient;',context);
  if(specifier==='next/server') return next(pathToFileURL(join(current,'node_modules/next/server.js')).href,context);
  if(specifier.startsWith('@/')){
    const root=context.parentURL?.startsWith(oldUrl)?oldPath:current;
    return next(pathToFileURL(join(root,specifier.slice(2)+'.ts')).href,context);
  }
  try{return next(specifier,context);}catch(error){
    if(specifier.startsWith('.')&&!specifier.endsWith('.ts') && context.parentURL?.startsWith('file:'))
      return next(specifier+'.ts',context);
    throw error;
  }
}});
const route='app/api/groups/[divvyId]/';
const {GET:oldBalances}=await load(route+'balances/route.ts',true);
const {writeExpense:oldWrite}=await load('app/api/_utils/expenses.ts',true);
const {GET:newBalances}=await load(route+'balances/route.ts');
const {GET:csv}=await load(route+'expenses/export.csv/route.ts');
const {GET:leaveStatus,POST:leave}=await load('app/api/groups/leave/route.ts');
const {GET:detail,PUT:edit}=await load(route+'expenses/[expenseId]/route.ts');
const {POST:split}=await load(route+'expenses/[expenseId]/splits/route.ts');
const {invitation}=await load('app/api/_utils/invitations.ts');
hooks.deregister();

const g='00000000-0000-0000-0000-000000000010';
const a='00000000-0000-0000-0000-000000000001';
const b='00000000-0000-0000-0000-000000000002';
const e='31000000-0000-0000-0000-000000000001';
const actor=async()=>({data:{user:{id:a}},error:null});
const req=new Request('https://preview.invalid/api/groups/'+g+'/balances');
const groupContext={params:Promise.resolve({divvyId:g})};
const expenseContext={params:Promise.resolve({divvyId:g,expenseId:e})};
const decode=path=>JSON.parse(readFileSync(path,'utf8').trim());
const before=decode(beforePath),after=decode(afterPath),newSnapshot=decode(newPath);
assert.equal(before.members.length,2);assert.equal(after.members.length,1);
for(const key of ['expenses','splits','confirmed','pendingCount']) assert.deepEqual(before[key],after[key],key+' history changed');
function installOldRows(data) {
  globalThis.rolloutDb={auth:{getUser:actor},from(table){
    let selection='',head=false,status='';
    const q={select(s,options={}){selection=s;head=options.head;return q;},
      eq(k,v){if(k==='status')status=v;return q;},in(){return q;},
      then(resolve){
        const rows=table==='divvy_members'?data.members:table==='expenses'?data.expenses:
          table==='expensesplits'?data.splits:table==='userprofiles'?data.profiles:data.confirmed;
        return resolve(head&&status==='pending'?{data:null,count:data.pendingCount,error:null}:
          {data:rows,count:rows.length,error:null});
      }};
    return q;
  }};
}
process.env.DIVVY_SETTLEMENT_LEDGER_ENABLED='1';
installOldRows(before);
const oldOk=await oldBalances(req,groupContext);
assert.equal(oldOk.status,200);
assert.equal((await oldOk.json()).member_balances.every(r=>r.net_balance===0),true);
installOldRows(after);
const oldAfter=await oldBalances(req,groupContext);
assert.equal(oldAfter.status,409);
assert.equal((await oldAfter.json()).ok,false);
globalThis.rolloutDb={auth:{getUser:actor},rpc:async(name)=>{
  assert.equal(name,'divvy_balance_snapshot');return {data:newSnapshot,error:null};
}};
const currentResponse=await newBalances(req,groupContext);
assert.equal(currentResponse.status,200);
const currentBody=await currentResponse.json();
assert(currentBody.member_balances.some(r=>r.user_id===b&&r.former===true&&r.net_balance===0));
assert.equal(currentBody.member_balances.every(r=>r.net_balance===0),true);
console.log('Exact published route: 200 before migration/exit; 409 after preserved exit. New route: 200, both balances zero, former identity retained.');

let oldCalls=0;
globalThis.rolloutDb={auth:{getUser:actor},rpc:async(name)=>{
  assert.equal(name,'divvy_save_expense');oldCalls++;
  // Real SQL rehearsal independently confirmed P1480 without mutation.
  return {error:{code:'P1480'}};
}};
const editBody={amount:'20.01',splits:[{userid:a,amount_cents:1001},{userid:b,amount_cents:1000}]};
const oldEdit=await oldWrite(new Request('https://preview.invalid/expense',{method:'PUT',body:JSON.stringify(editBody)}),g,e);
assert.equal(oldEdit.status,500);assert.equal(oldCalls,1);
console.log('Exact published editor rejects the revised schema (HTTP 500; one old RPC, no blind fallback).');

const missing=[];
globalThis.rolloutDb={auth:{getUser:actor},rpc:async(name)=>{
  missing.push(name);return {data:null,error:{code:'PGRST202',message:'unavailable test RPC'}};
},from(){throw Error('Unexpected direct fallback');}};
const responses=[
 [await newBalances(req,groupContext),'balance'],
 [await csv(req,groupContext),'CSV'],
 [await leaveStatus(new Request('https://preview.invalid/api/groups/leave?divvyId='+g)),'leave status'],
 [await leave(new Request('https://preview.invalid/api/groups/leave',{method:'POST',body:JSON.stringify({divvyId:g})})),'leave'],
 [await detail(req,expenseContext),'detail'],
 [await edit(new Request('https://preview.invalid/expense',{method:'PUT',headers:{'If-Match':'"1"'},body:JSON.stringify(editBody)}),expenseContext),'edit'],
 [await split(new Request('https://preview.invalid/split',{method:'POST',headers:{'If-Match':'"1"'},body:JSON.stringify({mode:'equal',userIds:[a]})}),expenseContext),'split'],
 [await invitation(e,false),'invite preview'],[await invitation(e,true,g,true),'invite redeem']
];
for(const [res,label] of responses){
  assert.equal(res.status,503,label);
  assert.equal((await res.json()).ok,false,label);
  assert.match(res.headers.get('cache-control')??'',/no-store/,label);
  assert.equal(res.headers.has('content-disposition'),false,label);
}
assert.deepEqual(missing,['divvy_balance_snapshot','divvy_expense_csv_snapshot','divvy_leave_group_status','divvy_leave_group',
'divvy_read_expense_edit','divvy_update_expense_revision','divvy_read_expense_edit','divvy_invite_preview_receipt','divvy_redeem_invite_receipt']);
console.log('New routes with old/missing RPC schema: 9/9 HTTP 503, no fallback, no advertised attachment, no-store.');
