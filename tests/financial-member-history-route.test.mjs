import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import test from 'node:test';

const hooks = registerHooks({
  resolve(s,c,n) {
    if (s==='next/server') return n('data:text/javascript,export const NextResponse=Response',c);
    if (s==='@/lib/supabase/server') return n('data:text/javascript,export const expenseClient=async()=>globalThis.historyFixture',c);
    if (s.startsWith('@/lib/')) return n(fileURLToPath(new URL('../'+s.slice(2)+'.ts',import.meta.url)),c);
    return n(s,c);
  },
});
const { GET } = await import('../app/api/groups/[divvyId]/balances/route.ts');
hooks.deregister();
process.env.DIVVY_SETTLEMENT_LEDGER_ENABLED='0';

const actor='00000000-0000-0000-0000-000000000001';
const former='11111111-0000-0000-0000-000000000002';
const group='00000000-0000-0000-0000-000000000003';
const charge='00000000-0000-0000-0000-000000000004';
const transfer='00000000-0000-0000-0000-000000000005';
const active={user_id:actor,role:'owner',former:false};
const history={user_id:former,role:null,former:true};
const expenses=[{id:charge,paidbyuserid:former,amount:'20.01',currency:'BRL'}];
const splits=[{expenseid:charge,participantuserid:former,amountowed:'10'},{expenseid:charge,participantuserid:actor,amountowed:'10.01'}];
const payments=[{id:transfer,from_user_id:actor,to_user_id:former,amount_cents:1001}];
const request=(query='',divvyId=group)=>GET(new Request('https://example.test/balances'+query),{params:Promise.resolve({divvyId})});
function stub({user=actor,authError=null,patch={},rpcError=null,throws=false}={}) {
  const calls=[];
  globalThis.historyFixture={
    auth:{getUser:async()=>({data:{user:user?{id:user}:null},error:authError})},
    async rpc(name,args) {
      calls.push({name,args});
      assert.equal(name,'divvy_balance_snapshot');
      if(throws) throw Error('indisponível');
      if(rpcError) return {data:null,error:rpcError};
      const {p_group,p_from,p_to,p_include_payments}=args;
      return {error:null,data:{
        divvyId:p_group,userId:user,from:p_from,to:p_to,includesPayments:p_include_payments,
        members:[active,history],memberCount:2,
        expenses,expenseCount:1,splits,splitCount:2,
        confirmed:p_include_payments?payments:[],confirmedCount:p_include_payments?1:0,pendingCount:0,
        profiles:[{id:actor,name:'Atual'}],...patch,
      }};
    },
    from() { assert.fail('Snapshot must not fall back to separate table queries'); },
  };
  return calls;
}

test('former identity balances preserved exactly after confirmed settlement and historical date view remains informational',async()=>{
  const previous=process.env.DIVVY_SETTLEMENT_LEDGER_ENABLED;
  process.env.DIVVY_SETTLEMENT_LEDGER_ENABLED='1';
  try {
    const calls=stub();
    const response=await request();
    assert.equal(response.status,200);
    assert.match(response.headers.get('cache-control'),/no-store/);
    assert.deepEqual(calls,[{name:'divvy_balance_snapshot',args:{p_group:group,p_from:null,p_to:null,p_include_payments:true}}]);
    const result=await response.json();
    assert.equal(result.settlement.basis,'confirmed_payments');
    assert.deepEqual(result.settlement.transfers,[]);
    const formerBalance=result.member_balances.find(x=>x.user_id===former);
    assert.deepEqual(formerBalance,{user_id:former,full_name:'Ex-integrante (11111111)',former:true,email:'',total_paid:20.01,total_owes:10,net_balance:0,balance_amount:0,confirmed_adjustment:-10.01,color:'gray'});
    const datedCalls=stub();
    const dated=await request('?from=2026-12-01');
    assert.equal(dated.status,200);
    const retrospective=await dated.json();
    assert.equal(retrospective.settlement.basis,'expenses_only');
    assert.equal(retrospective.settlement.historicalOnly,true);
    assert.deepEqual(retrospective.settlement.transfers,[{fromUserId:actor,toUserId:former,amountCents:1001}]);
    assert.deepEqual(datedCalls,[{name:'divvy_balance_snapshot',args:{p_group:group,p_from:'2026-12-01',p_to:null,p_include_payments:false}}]);
    stub({patch:{members:[active,{user_id:former,role:'member',former:false}]}});
    const rejoin=await request();
    assert.equal(rejoin.status,200);
    const returned=(await rejoin.json()).member_balances;
    assert.equal(returned.length,2);
    assert.equal(returned.find(x=>x.user_id===former).former,undefined);
    assert.deepEqual(returned.map(x=>[x.user_id,x.total_paid,x.total_owes,x.net_balance]), result.member_balances.map(x=>[x.user_id,x.total_paid,x.total_owes,x.net_balance]));
  } finally {
    if(previous===undefined) delete process.env.DIVVY_SETTLEMENT_LEDGER_ENABLED;
    else process.env.DIVVY_SETTLEMENT_LEDGER_ENABLED=previous;
  }
});

test('deny inactive or mismatched actors; fail closed on incomplete and malformed snapshot receipts',async()=>{
  stub({user:former,rpcError:{code:'42501'}});
  assert.equal((await request()).status,403);
  stub({user:former});
  assert.equal((await request()).status,403);
  for (const patch of [
    {divvyId:actor},{userId:former},{from:'2026-01-01'},{to:'2026-01-01'},{includesPayments:true},
    {memberCount:3},{memberCount:1001},{members:[active,active]},
    {members:[active,{...history,role:'admin'}]},{members:[active,{...history,former:false,role:['member']}]},
    {expenseCount:2},{expenseCount:1001},{splitCount:3},{splitCount:20001},
    {confirmedCount:1001},{pendingCount:1001},{pendingCount:-1},{pendingCount:0.5},
    {profiles:null},{profiles:[{id:actor,name:20}]},{profiles:[{id:former,name:'Não deve vazar'}]},{profiles:[{id:actor,name:null},{id:actor,name:'duplicado'}]},
    {expenses:[{...expenses[0],amount:20.01}]},{splits:[{...splits[0],amountowed:null},splits[1]]},
  ]) {
    stub({patch});
    const response=await request();
    assert.equal(response.status,503,JSON.stringify(patch));
    assert.match(response.headers.get('cache-control'),/no-store/);
    assert.equal((await response.json()).ok,false);
  }
  for(const rpcError of [{code:'P1541'},{code:'P1542'},{code:'PGRST202'},{}]){
    const calls=stub({rpcError});
    assert.equal((await request()).status,503);
    assert.equal(calls.length,1);
  }
  stub({throws:true});
  assert.equal((await request()).status,503);
});

test('invalid dates, missing auth, and authentication outage do not access the balance RPC',async()=>{
  let calls=stub({user:null});
  assert.equal((await request()).status,401);
  assert.equal(calls.length,0);
  calls=stub({authError:{status:401}});
  assert.equal((await request()).status,401);
  assert.equal(calls.length,0);
  calls=stub({authError:{name:'AuthSessionMissingError'}});
  assert.equal((await request()).status,401);
  assert.equal(calls.length,0);
  calls=stub({user:'non-uuid'});
  assert.equal((await request()).status,503);
  assert.equal(calls.length,0);
  calls=stub({authError:{status:503}});
  assert.equal((await request()).status,503);
  assert.equal(calls.length,0);
  for(const query of ['?from=0000-01-01','?from=2026-02-29','?from=2026-12-31&to=2026-12-30','?from=2026-12-01&from=2026-12-02','?to=bad','?to=2026-01-01&to=2026-01-02']){
    calls=stub();
    const response=await request(query);
    assert.equal(response.status,400,query);
    assert.match(response.headers.get('cache-control'),/no-store/);
    assert.equal(calls.length,0);
  }
  calls=stub();
  assert.equal((await request('', 'invalid')).status,400);
  assert.equal(calls.length,0);
});

test('financial integrity: no fake zero on omitted identities, invalid amounts, incomplete splits or imprecise totals',async()=>{
  for(const patch of [
    {members:[active],memberCount:1},
    {expenses:[{...expenses[0],currency:null}]},
    {expenses:[{...expenses[0],amount:'20.011'}]},
    {splits:[splits[0]],splitCount:1},
    {expenses:[{...expenses[0],amount:'90071992547409.91'}],splits:[{...splits[0],amountowed:'90071992547409.91'}],splitCount:1},
  ]){
    stub({patch});
    assert.equal((await request()).status,409,JSON.stringify(patch));
  }
  const calls=stub({patch:{members:[active],memberCount:1,expenses:[],expenseCount:0,splits:[],splitCount:0,profiles:[]}});
  const response=await request();
  assert.equal(response.status,200);
  const empty=await response.json();
  assert.equal(empty.total_expenses,0);
  assert.equal(empty.member_balances[0].net_balance,0);
  assert.equal(calls.length,1);
});

test('payment count and exact receipt validated independently, and the disabled ledger is not queried',async()=>{
  process.env.DIVVY_SETTLEMENT_LEDGER_ENABLED='1';
  try {
    stub({patch:{pendingCount:2}});
    const response=await request();
    assert.equal(response.status,200);
    assert.equal((await response.json()).settlement.pendingCount,2);
    for (const patch of [
      {confirmed:[payments[0],payments[0]],confirmedCount:2},
      {confirmedCount:0},
      {confirmed:[{...payments[0],amount_cents:'1001'}]},
    ]) {
      stub({patch});
      assert.equal((await request()).status,503);
    }
    for (const patch of [
      {confirmed:[{...payments[0],amount_cents:-1}]},
      {confirmed:[{...payments[0],to_user_id:actor}]},
      {confirmed:[{...payments[0],to_user_id:group}]},
    ]) {
      stub({patch});
      assert.equal((await request()).status,409);
    }
    const toCalls=stub();
    assert.equal((await request('?to=2026-12-31')).status,200);
    assert.deepEqual(toCalls[0].args,{p_group:group,p_from:null,p_to:'2026-12-31',p_include_payments:false});
  } finally { process.env.DIVVY_SETTLEMENT_LEDGER_ENABLED='0'; }
  const calls=stub();
  const expenseOnly=await request();
  assert.equal(expenseOnly.status,200);
  assert.equal((await expenseOnly.json()).settlement.basis,'expenses_only');
  assert.equal(calls[0].args.p_include_payments,false);
  stub({patch:{pendingCount:1}});
  assert.equal((await request()).status,503);
});
