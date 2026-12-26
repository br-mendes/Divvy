import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';
let input='';
for await (const chunk of process.stdin) input+=chunk;
const {accounts,g,app,gateway,expense}=JSON.parse(input);
const apiKey='local-build-only';
function client(){return createClient(gateway,apiKey,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}})}
async function api(path,cookie='',payload=undefined,code=200){
  const response=await fetch(app+path,{method:payload===undefined?'GET':'POST',redirect:'manual',
    headers:{...(cookie?{Cookie:cookie}:{}),...(payload===undefined?{}:{'Content-Type':'application/json',Origin:app})},
    body:payload===undefined?undefined:JSON.stringify(payload),signal:AbortSignal.timeout(10000)});
  assert.equal(response.status,code,'Next '+path+' returned unexpected status');
  return response;
}
async function signIn(account){
  const c=client(), {data,error}=await c.auth.signInWithPassword({email:account.email,password:account.password});
  assert.ok(!error && data.session && data.user?.id===account.id,'SDK login must return actual Auth session');
  assert.equal((await c.auth.getUser()).data.user?.id,account.id);
  const res=await api('/api/auth/session','',{access_token:data.session.access_token,refresh_token:data.session.refresh_token});
  assert.deepEqual(await res.json(),{ok:true,authenticated:true});
  const cookie=res.headers.getSetCookie().map(x=>x.split(';',1)[0]).filter(x=>!x.endsWith('=')).join('; ');
  assert.ok(cookie,'SSR cookie missing');
  assert.deepEqual(await (await api('/api/auth/session',cookie)).json(),{ok:true,authenticated:true});
  return {cookie,id:account.id};
}
const [a,b,c]=await Promise.all(accounts.map(signIn));
const cross=await fetch(app+'/api/auth/session',{method:'POST',headers:{Origin:'https://outside.example.invalid','Content-Type':'application/json'},body:JSON.stringify({access_token:'not-a-real-token',refresh_token:'not-a-real-token'})});
assert.equal(cross.status,403,'Cross-origin cookie sync denied');
console.log('Actual Supabase SDK password login → Next /api/auth/session SSR cookie → GET authenticated for 3 fake accounts: PASS');
const bal='/api/groups/'+g+'/balances';
const csv='/api/groups/'+g+'/expenses/export.csv?from=2026-12-14&to=2026-12-14';
const readBal=async (cookie,code=200)=>(await api(bal,cookie,undefined,code)).json();
const readCsv=async(cookie,code=200)=>{
  const r=await api(csv,cookie,undefined,code);
  assert.match(r.headers.get('cache-control')??'',/no-store/);
  if(code!==200){assert.equal(r.headers.get('content-disposition'),null);return null;}
  assert.match(r.headers.get('content-type')??'',/^text\/csv/);
  assert.match(r.headers.get('content-disposition')??'',/^attachment/);
  return Buffer.from(await r.arrayBuffer());
};
const baseline=await readBal(a.cookie), bytes=await readCsv(a.cookie);
assert.equal(baseline.total_expenses,1);
assert.equal(baseline.member_balances.find(m=>m.user_id===b.id)?.total_paid,10.01);
assert.equal(baseline.member_balances.find(m=>m.user_id===b.id)?.total_owes,10.01);
assert.equal(baseline.member_balances.find(m=>m.user_id===b.id)?.net_balance,0);
assert.ok(bytes.subarray(0,3).equals(Buffer.from([0xef,0xbb,0xbf])));
assert.match(bytes.toString('utf8'),new RegExp(expense));
assert.ok(bytes.toString('utf8').includes('10,01'));
assert.deepEqual(await readCsv(b.cookie),bytes);
await readBal(c.cookie,403);await readCsv(c.cookie,403);await readBal('',401);await readCsv('',401);
console.log('Next authenticated balance and CSV exact UTF-8/BOM bytes with real provider; anonymous/outsider HTTP 401/403: PASS');
const status=await (await api('/api/groups/leave?divvyId='+g,b.cookie)).json();
assert.equal(status.state,'eligible');
assert.deepEqual(await (await api('/api/groups/leave',b.cookie,{divvyId:g})).json(),{ok:true,divvyId:g,userId:b.id,action:'left'});
assert.deepEqual(await (await api('/api/auth/session',b.cookie)).json(),{ok:true,authenticated:true});
await readBal(b.cookie,403);await readCsv(b.cookie,403);
const sorted=rows=>[...rows].sort((x,y)=>x.userId.localeCompare(y.userId));
const after=await readBal(a.cookie);
assert.deepEqual(sorted(after.balances),sorted(baseline.balances));
assert.equal(after.member_balances.find(m=>m.user_id===b.id)?.former,true);
assert.deepEqual(await readCsv(a.cookie),bytes);
const invite=await (await api('/api/invite/send',a.cookie,{divvyId:g,email:accounts[1].email})).json();
assert.ok(invite.ok && invite.divvyId===g && invite.emailAccepted===false && invite.inviteLink.startsWith('/invite/'));
const token=invite.inviteLink.substring('/invite/'.length);
const preview=await (await api('/api/invites/'+token,b.cookie)).json();
assert.equal(preview.invite.divvy.id,g);
const accepted=await (await api('/api/invites/'+token+'/accept',b.cookie,{divvyId:g})).json();
assert.equal(accepted.divvyId,g);
const rejoined=await readBal(a.cookie);
assert.deepEqual(sorted(rejoined.balances),sorted(baseline.balances));
assert.equal(rejoined.member_balances.filter(m=>m.user_id===b.id).length,1);
assert.equal(rejoined.member_balances.find(m=>m.user_id===b.id)?.former,undefined);
assert.deepEqual(await readCsv(a.cookie),bytes);
assert.deepEqual(await readCsv(b.cookie),bytes);
console.log('Next SSR-cookie departure → former access denial with active Auth → historical data unchanged → app invitation preview/accept rejoin: PASS');
// Preserve app cookies only on stdin/stdout IPC? Never write credentials or tokens to files.
