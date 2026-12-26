import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';

const hook = registerHooks({resolve(specifier, context, next) {
  if (specifier === '@/lib/supabase/server') {
    return next('data:text/javascript,export const createSupabaseServerClient=async()=>globalThis.groupIsolationFixture;export const expenseClient=createSupabaseServerClient;', context);
  }
  if (specifier === '@/app/api/_utils/divvy') return next(new URL('../app/api/_utils/divvy.ts', import.meta.url).href, context);
  if (specifier === '@/app/api/_utils/supabase') return next(new URL('../app/api/_utils/supabase.ts', import.meta.url).href, context);
  if (specifier === '@/lib/supabase/env') return next('data:text/javascript,export const hasSupabaseEnv=()=>globalThis.groupIsolationFixture?.env!==false',context);
  if (specifier === '@/lib/recurrence') return next(new URL('../lib/recurrence.ts', import.meta.url).href,context);
  if (specifier === './splits') return next('./splits.ts',context);
  if (specifier === '@/app/api/_utils/invitations') return next(new URL('../app/api/_utils/invitations.ts', import.meta.url).href, context);
  if (specifier === 'next/server') return next('next/server.js', context);
  return next(specifier, context);
}});
const { GET } = await import('../app/api/groups/[divvyId]/route.ts');
const { requireMemberOrCreator } = await import('../app/api/_utils/divvy.ts');
const { requireUser } = await import('../app/api/_utils/supabase.ts');
const { GET: preview } = await import('../app/api/invites/[token]/route.ts');
const { POST: accept } = await import('../app/api/invites/[token]/accept/route.ts');
hook.deregister();

const groupA='20000000-0000-0000-0000-000000000010';
const groupB='20000000-0000-0000-0000-000000000020';
const ownerA='21000000-0000-0000-0000-000000000001';
const memberA='21000000-0000-0000-0000-000000000002';
const ownerB='21000000-0000-0000-0000-000000000003';
const request = divvyId => GET(new Request('https://example.invalid/api/groups/'+divvyId), {params:Promise.resolve({divvyId})});
const groups = [
  {id:groupA,creatorid:ownerA,name:'Grupo A',description:null,type:'trip',createdat:'2026-12-01T00:00:00Z',isarchived:false,is_fixed:true},
  {id:groupB,creatorid:ownerB,name:'Grupo B',description:'Outro',type:'trip',createdat:'2026-12-01T00:00:00Z',isarchived:false,is_fixed:false},
];
const roster = [
  {id:'22000000-0000-0000-0000-000000000001',divvy_id:groupA,user_id:ownerA,role:'owner',created_at:'2026-12-01T00:00:00Z'},
  {id:'22000000-0000-0000-0000-000000000002',divvy_id:groupA,user_id:memberA,role:'member',created_at:'2026-12-01T00:00:00Z'},
  {id:'22000000-0000-0000-0000-000000000003',divvy_id:groupB,user_id:ownerB,role:'owner',created_at:'2026-12-01T00:00:00Z'},
];
const profiles = [
  {id:ownerA,email:'owner-a@example.invalid'}, {id:memberA,email:'member-a@example.invalid'}, {id:ownerB,email:'foreign@example.invalid'},
];
const secret='internal fixture error';
const errorResult={data:null,error:{code:'42P01',message:secret}};
function fixture(options={}) {
  const reads=[]; let rosterReads=0,memberReads=0;
  const {user=memberA,groupsData=groups,rosterData=roster,profileData=profiles}=options;
  globalThis.groupIsolationFixture={
    env:options.env,
    auth:{getUser:async()=>{
      if(options.authThrow) throw Error(secret);
      return options.authResult??{data:{user:user?{id:user}:null},error:null};
    }},
    from(table) {
      const filters={}; let inIds; let columns; let countMode;
      const record=()=>reads.push({table,filters:{...filters},inIds,columns,countMode});
      const q={
        select:(selected,options)=>{columns=selected;countMode=options?.count;return q;},
        eq:(name,value)=>{filters[name]=value;return q;},
        in:(name,values)=>{assert.equal(name,'id');inIds=values;return q;},
        limit:()=>q,
        maybeSingle:async()=>{
          record();
          if(table==='divvies'){
            if(options.groupThrow) throw Error(secret);
            return options.groupResult??{data:groupsData.find(row=>row.id===filters.id)??null,error:null};
          }
          if(table==='divvy_members'){
            if(options.memberThrow) throw Error(secret);
            if(memberReads++ && options.latestMemberResult) return options.latestMemberResult;
            return options.memberResult??{data:rosterData.find(row=>row.divvy_id===filters.divvy_id&&row.user_id===filters.user_id)??null,error:null};
          }
          // A stale legacy mirror would authorize the request if used.
          if(table==='divvymembers') return {data:{divvyid:filters.divvyid,userid:filters.userid,role:'admin'},error:null};
          if(table==='groups') return {data:groupsData.find(row=>row.id===filters.id)??null,error:null};
          throw Error('Unexpected table '+table);
        },
        then(resolve,reject) {
          record();
          if(table==='divvy_members'){
            const data=rosterReads++ && options.latestRoster!==undefined ? options.latestRoster : rosterData.filter(row=>row.divvy_id===filters.divvy_id);
            return resolve(options.rosterResult??{data,count:options.rosterCount??data.length,error:null});
          }
          if(table==='userprofiles'){
            if(options.profileThrow) return reject(Error(secret));
            const data=profileData.filter(row=>inIds?.includes(row.id));
            return resolve(options.profileResult??{data,count:data.length,error:null});
          }
          return resolve(errorResult);
        },
      };
      return q;
    },
  };
  return reads;
}

async function checked(res,status) {
  assert.equal(res.status,status);
  assert.match(res.headers.get('cache-control')??'',/private, no-store/);
  const body=await res.json();
  assert.equal(body.ok,status===200);
  assert(!JSON.stringify(body).includes(secret));
  return body;
}

test('detalhe exige participação atual e devolve apenas os contatos do grupo pedido',async()=>{
  const reads=fixture();
  const body=await checked(await request(groupA),200);
  assert.equal(body.group.id,groupA);
  assert.deepEqual(body.members.map(row=>[row.userid,row.email]),[[ownerA,profiles[0].email],[memberA,profiles[1].email]]);
  assert.equal(body.userId,memberA);
  assert(!('canClose' in body));
  assert(!JSON.stringify(body).includes('foreign@example.invalid'));
  const rosterReads=reads.filter(r=>r.table==='divvy_members'&&!r.filters.user_id);
  assert.equal(rosterReads.length,2);
  assert(rosterReads.every(r=>r.countMode==='exact'&&r.filters.divvy_id===groupA));
  const profileRead=reads.find(r=>r.table==='userprofiles');
  assert.deepEqual(profileRead.inIds,[ownerA,memberA]);
  assert.equal(profileRead.countMode,'exact');
  assert(reads.every(r=>['divvies','divvy_members','userprofiles'].includes(r.table)));
});

test('sem vínculo não expõe grupo ou consulta perfis; criador sem registro também negado',async()=>{
  for(const options of [{user:ownerB},{user:ownerA,rosterData:roster.filter(row=>row.user_id!==ownerA)}]){
    const reads=fixture(options);
    await checked(await request(groupA),403);
    assert(reads.every(r=>r.table!=='userprofiles'));
  }
});

test('erro de vínculo canônico nunca autoriza por espelho legado',async()=>{
  for(const options of [{memberResult:errorResult},{memberThrow:true}]){
    const reads=fixture(options);
    await checked(await request(groupA),503);
    assert(reads.every(r=>['divvies','divvy_members'].includes(r.table)));
    assert(!reads.find(r=>r.table==='divvymembers'));
  }
});

test('falha do cadastro canônico nunca recorre a tabela ou coluna alternativa',async()=>{
  for(const options of [{groupResult:errorResult},{groupThrow:true}]){
    const reads=fixture(options);
    await checked(await request(groupA),503);
    assert.deepEqual(reads.map(r=>r.table),['divvies']);
  }
});
test('grupo inexistente e UUID inválido não consultam lista ou perfis',async()=>{
  let reads=fixture({groupResult:{data:null,error:null}});
  await checked(await request(groupA),404);
  assert.deepEqual(reads.map(r=>r.table),['divvies']);
  reads=fixture();
  await checked(await request('invalid-group'),400);
  assert.deepEqual(reads,[]);
});
test('resposta de grupo ou vínculo incorreta falha fechada',async()=>{
  for(const options of [
    {groupResult:{data:groups[1],error:null}},
    {groupResult:{data:{...groups[0],creatorid:17},error:null}},
    {groupResult:{data:{...groups[0],isarchived:null},error:null}},
    {memberResult:{data:roster[2],error:null}},
    {memberResult:{data:{...roster[1],user_id:ownerA},error:null}},
    {memberResult:{data:{...roster[1],role:'superadmin'},error:null}},
    {memberResult:{data:{...roster[1],role:'owner'},error:null}},
    {user:ownerA,memberResult:{data:{...roster[0],role:'admin'},error:null}},
  ]){
    fixture(options);
    await checked(await request(groupA),503);
  }
});
test('lista inconsistente (contagem, duplicação, escopo, roles, autor, proprietários) é indisponível',async()=>{
  const [owner,member,other]=roster;
  for(const result of [
    errorResult,
    {data:[owner,member],count:3,error:null},
    {data:[owner,member],count:null,error:null},
    {data:[owner,member,member],count:3,error:null},
    {data:[owner,{...member,id:owner.id}],count:2,error:null},
    {data:[owner,member,other],count:3,error:null},
    {data:[owner,{...member,role:'admin-ish'}],count:2,error:null},
    {data:[member],count:1,error:null},
    {data:[owner,{...member,role:'owner'}],count:2,error:null},
    {data:[{...owner,role:'admin'},member],count:2,error:null},
  ]){
    fixture({rosterResult:result});
    await checked(await request(groupA),503);
  }
});
test('desaparecimento de integrante durante a leitura não entrega roster ou contatos antigos',async()=>{
  for(const [latestRoster,latestMemberResult,status] of [
    [[roster[0]],{data:null,error:null},403],
    [[],{data:null,error:null},403],
    [[roster[0]],{data:roster[1],error:null},503],
    [[],errorResult,503],
    [[roster[0],{...roster[1],role:'admin'}],undefined,503],
  ]){
    fixture({latestRoster,latestMemberResult});
    const result=await checked(await request(groupA),status);
    assert(!('members' in result));
  }
});
test('perfil estrangeiro, duplicado, incompleto ou erro não gera resposta parcial',async()=>{
  for(const result of [errorResult,
    {data:[profiles[0],profiles[2]],count:2,error:null},
    {data:[profiles[0],profiles[0]],count:2,error:null},
    {data:[profiles[0]],count:2,error:null},
    {data:[{id:ownerA,email:123}],count:1,error:null},
  ]){
    fixture({profileResult:result});
    await checked(await request(groupA),503);
  }
  fixture({profileThrow:true});
  await checked(await request(groupA),503);
  fixture({profileData:[profiles[0]]});
  const body=await checked(await request(groupA),200);
  assert.equal(body.members.find(row=>row.userid===memberA).email,null);
});
test('capacidades de fechamento e fixação pertencem exclusivamente ao criador owner atual',async()=>{
  const prior=process.env.DIVVY_RECURRING_RULES_ENABLED;
  process.env.DIVVY_RECURRING_RULES_ENABLED='1';
  try{
    fixture({user:ownerA});
    let body=await checked(await request(groupA.toUpperCase()),200);
    assert.equal(body.canClose,true);
    assert.equal(body.canEditFixed,true);
    assert.equal(body.group.is_fixed,true);
    fixture({rosterData:[roster[0],{...roster[1],role:'admin'},roster[2]]});
    body=await checked(await request(groupA),200);
    assert(!('canClose' in body));
    assert(!('canEditFixed' in body));
    fixture({user:ownerA,groupsData:[{...groups[0],isarchived:true},groups[1]]});
    body=await checked(await request(groupA),200);
    assert(!('canClose' in body));
    fixture({groupsData:[{...groups[0],is_fixed:undefined},groups[1]]});
    await checked(await request(groupA),503);
  }finally{
    if(prior===undefined) delete process.env.DIVVY_RECURRING_RULES_ENABLED;
    else process.env.DIVVY_RECURRING_RULES_ENABLED=prior;
  }
});
test('detalhe sem sessão ou sessão expirada não consulta dados; indisponibilidade Auth não força logout',async()=>{
  for(const [options,status] of [[{user:null},401],[{authResult:{data:null,error:{name:'AuthSessionMissingError'}}},401],
    [{authResult:{data:null,error:{status:503,message:secret}}},503],[{authThrow:true},503],[{env:false},503]]){
    const reads=fixture(options);
    await checked(await request(groupA),status);
    assert.deepEqual(reads,[]);
  }
});
test('helper compartilhado nega acesso por falha do espelho, vínculo ausente, role inválida e grupo estrangeiro',async()=>{
  for(const [options,status] of [[{memberResult:errorResult},503],[{memberResult:{data:null,error:null}},403],
    [{memberResult:{data:{...roster[1],role:'owner'},error:null}},503],
    [{groupResult:{data:groups[1],error:null}},503]]){
    fixture(options);
    const perm=await requireMemberOrCreator(globalThis.groupIsolationFixture,groupA,memberA);
    assert.equal(perm.ok,false);
    await checked(perm.error,status);
  }
  fixture({user:ownerA});
  const owner=await requireMemberOrCreator(globalThis.groupIsolationFixture,groupA,ownerA);
  assert.equal(owner.ok,true);assert.equal(owner.role,'owner');assert.equal(owner.isCreator,true);assert.equal(owner.isAdmin,true);
  fixture();
  const member=await requireMemberOrCreator(globalThis.groupIsolationFixture,groupA,memberA);
  assert.equal(member.ok,true);assert.equal(member.isAdmin,false);
});
test('helper requireUser preserva códigos de sessão e distingue erro operacional, sem expor provider',async()=>{
  for(const [options,status] of [[{user:null},401],[{authResult:{data:null,error:{code:'invalid_jwt'}}},401],
    [{authResult:{data:null,error:{status:500,message:secret}}},503],[{authThrow:true},503],[{env:false},503]]){
    fixture(options);
    const auth=await requireUser();
    assert.equal(auth.user,null);
    await checked(auth.error,status);
  }
});

test('invite entry routes use session-bound RPCs and the group returned by acceptance', async () => {
  const token = '00000000-0000-0000-0000-000000000110';
  const otherGroup = '00000000-0000-0000-0000-000000000020';
  const acceptedGroup = '00000000-0000-0000-0000-000000000010';
  const calls = [];
  globalThis.groupIsolationFixture = {
    auth:{getUser:async()=>({data:{user:{id:'invited-member'}}})},
    rpc:async(name, args)=>{
      calls.push([name,args]);
      return {data:{token,userId:'invited-member',divvyId:acceptedGroup,name:'Grupo A'}};
    },
  };
  const req = new Request('https://example.invalid/api/invites/'+token+'?divvyId='+otherGroup);
  const props = {params:Promise.resolve({token})};
  const info = await preview(req, props);
  assert.equal(info.headers.get('cache-control'),'no-store');
  assert.deepEqual(await info.json(),{ok:true,invite:{valid:true,token,divvy:{id:acceptedGroup,name:'Grupo A'}}});
  const response = await accept(new Request(req.url,{method:'POST',body:JSON.stringify({divvyId:acceptedGroup})}), props);
  assert.equal(response.headers.get('cache-control'),'no-store');
  assert.deepEqual(await response.json(),{ok:true,token,divvyId:acceptedGroup});
  assert.deepEqual(calls,[['divvy_invite_preview_receipt',{p_token:token}],['divvy_redeem_invite_receipt',{p_token:token,p_group:acceptedGroup}]]);
});

test('invite entry routes stop unsigned callers and do not claim success for unavailable invites', async () => {
  const token = '00000000-0000-0000-0000-000000000110';
  const makeReq = () => new Request('https://example.invalid/api/invites/'+token,{method:'POST',body:JSON.stringify({divvyId:'00000000-0000-0000-0000-000000000010'})});
  const props = {params:Promise.resolve({token})};
  let calls = 0;
  const rpc = async()=>{calls++; return {error:{code:'42501',message:'internal fixture error'}}};
  globalThis.groupIsolationFixture = {auth:{getUser:async()=>({data:{user:null}})},rpc};
  assert.equal((await accept(makeReq(),props)).status,401);
  assert.equal(calls,0);
  globalThis.groupIsolationFixture = {auth:{getUser:async()=>({data:{user:{id:'invited-member'}}})},rpc};
  const denied = await accept(makeReq(),props);
  assert.equal(denied.status,403);
  assert.deepEqual(await denied.json(),{ok:false,message:'Convite indisponível. Confira a validade e a conta conectada.',error:'Convite indisponível. Confira a validade e a conta conectada.'});
  assert.equal(calls,1);
});
