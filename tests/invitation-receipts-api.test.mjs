import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';
const hook=registerHooks({resolve(s,c,n){
  if(s==='@/lib/supabase/server')return n('data:text/javascript,export const expenseClient=async()=>globalThis.inviteFixture',c);
  if(s==='@/app/api/_utils/invitations')return n(new URL('../app/api/_utils/invitations.ts',import.meta.url).href,c);
  if(s==='next/server')return n('next/server.js',c);
  return n(s,c);
}});
const {GET:preview}=await import('../app/api/invites/[token]/route.ts');
const {POST:accept}=await import('../app/api/invites/[token]/accept/route.ts');
const {POST:legacy}=await import('../app/api/invite/accept/route.ts');
const {POST:send}=await import('../app/api/invite/send/route.ts');
hook.deregister();
const group='00000000-0000-0000-0000-000000000010',token='00000000-0000-0000-0000-000000000110',actor='00000000-0000-0000-0000-000000000002';
const email='invite@example.invalid';
const data={token,divvyId:group,userId:actor,email,name:'Grupo A'};
const props=(value=token)=>({params:Promise.resolve({token:value})});
const post=(body)=>new Request('https://example.invalid/api/invite',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
const lookup=()=>new Request('https://example.invalid/api/invites/'+token);
function fixture({user=actor,response={data},reject=false,authError=null}={}) {
  const calls=[];
  globalThis.inviteFixture={
    auth:{getUser:async()=>({data:{user:user?{id:user}:null},error:authError})},
    rpc:async(name,args)=>{calls.push([name,args]);if(reject)throw Error('fixture connection');return response;}
  };
  return calls;
}
async function fail(response,status){
  assert.equal(response.status,status);
  assert.match(response.headers.get('cache-control'),/no-store/);
  assert.equal((await response.json()).ok,false);
}
test('preview and reviewed accept only confirm token, current actor and exact group',async()=>{
  const calls=fixture();
  const info=await preview(lookup(),props());
  assert.equal(info.status,200);
  assert.deepEqual(await info.json(),{ok:true,invite:{valid:true,token,divvy:{id:group,name:'Grupo A'}}});
  const result=await accept(post({divvyId:group}),props());
  assert.equal(result.status,200);
  assert.deepEqual(await result.json(),{ok:true,token,divvyId:group});
  assert.deepEqual(calls,[['divvy_invite_preview_receipt',{p_token:token}],['divvy_redeem_invite_receipt',{p_token:token,p_group:group}]]);
});
test('no false success, no missing review, and no competing retry',async()=>{
  for(const body of [null,{}, {...data,token:group},{...data,userId:group},{...data,divvyId:'wrong'}]){
    const calls=fixture({response:{data:body}});
    await fail(await preview(lookup(),props()),body===null?403:503);
    await fail(await accept(post({divvyId:group}),props()),503);
    assert.equal(calls.length,2);
  }
  fixture({response:{data:{...data,divvyId:token}}});
  await fail(await accept(post({divvyId:group}),props()),503);
  fixture({response:{data:{...data,name:' '}}});
  await fail(await preview(lookup(),props()),503);
  const none=fixture();
  await fail(await accept(post({}),props()),400);
  await fail(await preview(lookup(),props(token+'\n')),400);
  await fail(await legacy(post({token,inviteToken:group})),400);
  assert.equal(none.length,0);
});
test('auth, permission, lock, unsupported RPC and connection are distinct no-store results',async()=>{
  const none=fixture({user:null});
  for(const result of [await preview(lookup(),props()),await accept(post({divvyId:group}),props()),await send(post({divvyId:group,email}))]) await fail(result,401);
  assert.equal(none.length,0);
  for(const [authError,status] of [[{name:'AuthSessionMissingError',status:400},401],[{status:503},503],[{name:'AuthRetryableFetchError',status:0},503]]){
    const absent=fixture({user:null,authError});
    await fail(await preview(lookup(),props()),status);
    await fail(await send(post({divvyId:group,email})),status);
    assert.equal(absent.length,0);
  }
  for(const [code,status] of [['42501',403],['55P03',409],['P1520',409],['PGRST202',503]]) {
    const calls=fixture({response:{error:{code}}});
    await fail(await preview(lookup(),props()),status);
    await fail(await accept(post({divvyId:group}),props()),status);
    assert.equal(calls.length,2);
  }
  fixture({reject:true});
  await fail(await accept(post({divvyId:group}),props()),503);
});
test('legacy accept still binds exact session and token',async()=>{
  const calls=fixture();
  assert.equal((await legacy(post({token}))).status,200);
  assert.deepEqual(calls,[['divvy_redeem_invite_receipt',{p_token:token,p_group:null}]]);
});
test('send never contacts provider for unconfirmed creation; errors remain scoped',async t=>{
  const fetch=t.mock.method(globalThis,'fetch',async()=>assert.fail('Provider must not be called'));
  for(const [code,status] of [['42501',403],['22023',400],['55P03',409],['PGRST202',503]]) {
    const calls=fixture({response:{error:{code}}});
    await fail(await send(post({divvyId:group,email})),status);
    assert.equal(calls.length,1);
  }
  for(const bad of [null,{}, {...data,userId:token},{...data,divvyId:token},{...data,email:'other@example.invalid'}, {...data,token:'bad'}]){
    fixture({response:{data:bad}});
    await fail(await send(post({divvyId:group,email})),503);
  }
  const none=fixture();
  for(const body of [{divvyId:group+'\n',email},{divvyId:group,email:'x,y@example.invalid'},{divvyId:group,email:'x@y'}])
    await fail(await send(post(body)),400);
  assert.equal(none.length,0);
  assert.equal(fetch.mock.callCount(),0);
});
test('one synthetic Mailjet response must agree with intended recipient; ambiguity preserves the manual link',async t=>{
  const oldKey=process.env.MAILJET_API_KEY,oldSecret=process.env.MAILJET_SECRET_KEY;
  process.env.MAILJET_API_KEY='synthetic-key';process.env.MAILJET_SECRET_KEY='synthetic-secret';
  t.after(()=>{for(const [key,value] of [['MAILJET_API_KEY',oldKey],['MAILJET_SECRET_KEY',oldSecret]]){if(value===undefined)delete process.env[key];else process.env[key]=value;}});
  const receipt={Status:'success',To:[{Email:email,MessageUUID:'synthetic-receipt'}],Cc:[],Bcc:[]};
  let providerBody,providerStatus,throwConnection=false;
  const sendMock=t.mock.method(globalThis,'fetch',async(url,init)=>{
    assert.equal(url,'https://api.mailjet.com/v3.1/send');
    const messages=JSON.parse(init.body).Messages;
    assert.equal(messages.length,1);
    assert.deepEqual(messages[0].To,[{Email:email}]);
    assert.match(messages[0].TextPart,new RegExp(token));
    if(throwConnection)throw Error('lost response');
    return Response.json(providerBody,{status:providerStatus});
  });
  for(const [body,status,expected] of [
    [{Messages:[receipt]},200,true],
    [{Messages:[{...receipt,To:[{Email:'other@example.invalid',MessageUUID:'other'}]}]},200,false],
    [{Messages:[{...receipt,To:[{Email:email}]}]},200,false],
    [{Messages:[{...receipt,To:[...receipt.To,...receipt.To]}]},200,false],
    [{Messages:[{...receipt,Cc:[{Email:'other@example.invalid'}]}]},200,false],
    [{Messages:[{...receipt,Status:'error'}]},200,false],
    [{Messages:[{...receipt,Errors:[{}]}]},200,false],
    [{Messages:[receipt,receipt]},200,false],
    [{Messages:[receipt]},206,false],
    [{Messages:[receipt]},503,false],
    [null,200,false],
  ]){
    providerBody=body;providerStatus=status;
    const calls=fixture();
    const response=await send(post({divvyId:group,email:' INVITE@example.invalid '}));
    assert.equal(response.status,200);
    assert.match(response.headers.get('cache-control'),/no-store/);
    assert.deepEqual(await response.json(),{ok:true,divvyId:group,email,emailAccepted:expected,inviteLink:'/invite/'+token});
    assert.deepEqual(calls,[['divvy_issue_invite_receipt',{p_group:group,p_email:email}]]);
  }
  throwConnection=true;fixture();
  assert.equal((await (await send(post({divvyId:group,email}))).json()).emailAccepted,false);
  assert.equal(sendMock.mock.callCount(),12);
  delete process.env.MAILJET_API_KEY;delete process.env.MAILJET_SECRET_KEY;
  fixture();
  assert.equal((await (await send(post({divvyId:group,email}))).json()).emailAccepted,false);
  assert.equal(sendMock.mock.callCount(),12);
});
