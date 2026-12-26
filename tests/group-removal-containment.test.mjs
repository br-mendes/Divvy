import { registerHooks } from 'node:module';
import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';

const source = code => 'data:text/javascript,'+encodeURIComponent(code);
const hooks = registerHooks({
  resolve(specifier, context, next) {
    if(specifier==='next/server') return next('next/server.js',context);
    if(specifier==='@/app/api/_utils/supabase') return next(source('export async function requireUser(){return globalThis.removalFixture.auth}'), context);
    if(specifier==='@/app/api/_utils/divvy') return next(source(
      'export async function requireMemberOrCreator(){return globalThis.removalFixture.perm}'
    ), context);
    if(specifier==='@/app/api/_utils/removalDecision') return next(new URL('../app/api/_utils/removalDecision.ts',import.meta.url).href,context);
    return next(specifier,context);
  },
});
const { POST: remove } = await import('../app/api/groups/[divvyId]/members/remove/route.ts');
const { POST: approve } = await import('../app/api/groups/[divvyId]/requests/[requestId]/approve/route.ts');
const { POST: reject } = await import('../app/api/groups/[divvyId]/requests/[requestId]/reject/route.ts');
const { POST: decide } = await import('../app/api/groups/[divvyId]/removal-requests/[requestId]/decide/route.ts');
const leaveAll = await import('../app/api/account/leave-all/route.ts');
const deleteAccount = await import('../app/api/account/delete/route.ts');
const balance = await import('../app/api/balance/route.ts');
const dashboard = await import('../app/api/dashboard/data/route.ts');
const stub0 = await import('../app/api/admin/requests/route.ts');
const stub1 = await import('../app/api/groups/[divvyId]/me/permissions/route.ts');
const stub2 = await import('../app/api/groups/[divvyId]/invites/route.ts');
const stub3 = await import('../app/api/groups/[divvyId]/invites/list/route.ts');
const stub4 = await import('../app/api/groups/[divvyId]/invites/[inviteId]/revoke/route.ts');
const stub5 = await import('../app/api/groups/[divvyId]/invites/[inviteId]/resend/route.ts');
const stub6 = await import('../app/api/groups/[divvyId]/members/[userId]/remove/route.ts');
hooks.deregister();

const group='00000000-0000-0000-0000-000000000010', actor='00000000-0000-0000-0000-000000000001';
const target='00000000-0000-0000-0000-000000000002', id='00000000-0000-0000-0000-000000000003';
const ctx = {params:Promise.resolve({divvyId:group,requestId:id})};
const request = body=>new Request('https://divvy.test',{method:'POST',body:JSON.stringify(body)});
const receipt={id,divvyid:group,status:'pending',type:'remove_member',target_userid:target,requested_by:actor,receipt_verified:true};
const rejection={id,divvyid:group,status:'rejected',type:'remove_member',decided_by:actor};
async function fixture(isAdmin,run,options={}) {
  const calls=[];
  globalThis.removalFixture={
    auth: options.auth ?? {user:{id:actor},supabase:{
      from(table) {
        calls.push(['from',table]);
        assert.equal(table,'divvy_requests');
        if(options.throw) throw Error('segredo do provedor');
        const q={};
        for(const m of ['select','eq','insert','update']){
          q[m]=(...args)=>{calls.push([m,...args]);return q;};
        }
        q.single=async()=>options.result??({data:receipt,error:null});
        q.maybeSingle=async()=>options.result??({data:rejection,error:null});
        q.delete=()=>{assert.fail('não pode excluir integrante');};
        return q;
      },
    }},
    perm:options.perm??{ok:true,isAdmin},
  };
  try { await run(calls); } finally { delete globalThis.removalFixture; }
}
async function check(response,status) {
  assert.equal(response.status,status);
  assert.equal(response.headers.get('cache-control'),'private, no-store');
  const body=await response.json();
  assert.equal(body.ok,status===200);
  if(status!==200) assert.doesNotMatch(JSON.stringify(body),/segredo do provedor|database detail/);
  return body;
}

test('administrador: remoção direta e ambas as aprovações bloqueadas sem consulta de mutação',async()=>{
  await fixture(true,async calls=>{
    for(const response of [
      await remove(request({userIdToRemove:target}),ctx),
      await approve(request({}),ctx),
      await decide(request({decision:'approved'}),ctx),
    ]) await check(response,501);
    assert.deepEqual(calls,[]);
  });
});
test('membro: não pode decidir remoção de terceiros',async()=>{
  await fixture(false,async calls=>{
    for(const response of [
      await approve(request({}),ctx),
      await decide(request({decision:'approved'}),ctx),
      await decide(request({decision:'rejected'}),ctx),
      await reject(request({}),ctx),
    ]) await check(response,403);
    assert.deepEqual(calls,[]);
  });
});
test('membro comum: confirma somente o receipt exato, sem excluir pessoa',async()=>{
  await fixture(false,async calls=>{
    const body=await check(await remove(request({userIdToRemove:target,reason:' Solicitação sintética ',receipt_verified:true}),ctx),200);
    assert.deepEqual(body,{ok:true,action:'requested',request:receipt});
    assert.deepEqual(calls,[
      ['from','divvy_requests'],
      ['insert',{divvyid:group,requested_by:actor,target_userid:target,status:'pending',type:'remove_member',reason:'Solicitação sintética'}],
      ['select','id,divvyid,type,status,requested_by,target_userid,receipt_verified'],
    ]);
  });
});
for(const [name,result,status] of [
  ['duplicata exata',{data:null,error:{code:'23505'}},409],
  ['conflito de saída',{data:null,error:{code:'55P03'}},409],
  ['UUID inválido',{data:null,error:{code:'22P02'}},400],
  ['RLS',{data:null,error:{code:'42501'}},403],
  ['falha genérica',{data:null,error:{message:'database detail'}},503],
  ['zero recibos',{data:null,error:null},503],
  ['identificador inválido',{data:{...receipt,id:'não uuid'},error:null},503],
  ['marcador ausente',{data:{...receipt,receipt_verified:undefined},error:null},503],
  ['legado',{data:{...receipt,receipt_verified:false},error:null},503],
  ['outro grupo',{data:{...receipt,divvyid:target},error:null},503],
  ['outro solicitante',{data:{...receipt,requested_by:target},error:null},503],
  ['outro integrante',{data:{...receipt,target_userid:actor},error:null},503],
  ['outro tipo',{data:{...receipt,type:'other'},error:null},503],
  ['status final',{data:{...receipt,status:'approved'},error:null},503],
]) test('criação não confirma: '+name,async()=>{
  await fixture(false,async calls=>{
    await check(await remove(request({userIdToRemove:target}),ctx),status);
    assert.equal(calls.filter(c=>c[0]==='insert').length,1);
  },{result});
});
test('criação malformada, saída própria e sessão/permissão negadas não gravam',async()=>{
  await fixture(false,async calls=>{
    await check(await remove(request({userIdToRemove:actor}),ctx),400);
    await check(await remove(request({userIdToRemove:123}),ctx),400);
    await check(await remove(new Request('https://divvy.test',{method:'POST',body:'{'}),ctx),400);
    assert.deepEqual(calls,[]);
  });
  for(const [options,status] of [
    [{auth:{error:Response.json({ok:false},{status:401})}},401],
    [{perm:{ok:false,error:Response.json({ok:false},{status:403})}},403],
  ]) await fixture(false,async calls=>{
    await check(await remove(request({userIdToRemove:target}),ctx),status);
    assert.deepEqual(calls,[]);
  },options);
});
test('administrador: ambas as rejeições conferem o retorno do UPDATE exatamente, sem excluir pessoa',async()=>{
  for(const [action,body] of [[decide,{decision:'rejected',note:'Rejeitado'}],[reject,{}]]) {
    await fixture(true,async calls=>{
      assert.deepEqual((await check(await action(request(body),ctx),200)).request,rejection);
      const payload=calls.find(c=>c[0]==='update')[1];
      assert.equal(payload.status,'rejected');
      assert.equal(payload.decided_by,actor);
      if(action===decide) assert.equal(payload.note,'Rejeitado');
      else assert.equal('note' in payload,false);
      assert.equal(calls.filter(c=>c[0]==='update').length,1);
      assert.deepEqual(calls.filter(c=>c[0]==='eq'),[['eq','divvyid',group],['eq','id',id],['eq','type','remove_member'],['eq','status','pending']]);
    });
  }
});
for(const [name,result,status] of [
  ['zero linhas',{data:null,error:null},409],
  ['UUID inválido',{data:null,error:{code:'22P02'}},400],
  ['conflito simultâneo',{data:null,error:{code:'55P03'}},409],
  ['RLS',{data:null,error:{code:'42501'}},403],
  ['erro de DB',{data:null,error:{message:'database detail'}},503],
  ...Object.entries({id:target,divvyid:target,type:'other',status:'approved',decided_by:target})
    .map(([key,value])=>[key,{data:{...rejection,[key]:value},error:null},503]),
]) test('rejeição não confirma: '+name,async()=>{
  for(const [action,body] of [[decide,{decision:'rejected'}],[reject,{}]]) {
    await fixture(true,async calls=>{
      await check(await action(request(body),ctx),status);
      assert.equal(calls.filter(c=>c[0]==='update').length,1);
    },{result});
  }
});
test('nota vazia é gravada como nula, sem mudar o contrato da rejeição',async()=>{
  await fixture(true,async calls=>{
    await check(await decide(request({decision:'REJECTED',note:'  '}),ctx),200);
    assert.equal(calls.find(c=>c[0]==='update')[1].note,null);
  });
});
test('decisão inválida e respostas negadas nunca gravam',async()=>{
  await fixture(true,async calls=>{
    await check(await decide(request({decision:'invalid'}),ctx),400);
    await check(await decide(request({}),ctx),400);
    await check(await decide(new Request('https://divvy.test',{method:'POST',body:'{'}),ctx),400);
    assert.deepEqual(calls,[]);
  });
  for(const [action,body] of [[decide,{decision:'rejected'}],[reject,{}],[approve,{}]]) {
    for(const [options,status] of [
      [{auth:{error:Response.json({ok:false},{status:401})}},401],
      [{perm:{ok:false,error:Response.json({ok:false},{status:403})}},403],
    ]) await fixture(true,async calls=>{
      await check(await action(request(body),ctx),status);
      assert.deepEqual(calls,[]);
    },options);
  }
});
test('falha de transporte não vira sucesso nem reenvia',async()=>{
  await fixture(false,async calls=>{
    await check(await remove(request({userIdToRemove:target}),ctx),503);
    assert.deepEqual(calls,[['from','divvy_requests']]);
  },{throw:true});
  await fixture(true,async calls=>{
    await check(await reject(request({}),ctx),503);
    assert.deepEqual(calls,[['from','divvy_requests']]);
  },{throw:true});
});

test('rotas sem implementação: cinco métodos em cada uma falham mesmo com chave fictícia',async()=>{
  const previous=process.env.SUPABASE_SERVICE_ROLE_KEY;
  try {
    for(const value of [undefined,'synthetic']) {
      if (value===undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
      else process.env.SUPABASE_SERVICE_ROLE_KEY=value;
      for(const [path,route] of [
        ['account/leave-all',leaveAll],['account/delete',deleteAccount],['balance',balance],['dashboard/data',dashboard],
        ['admin/requests',stub0],
        ['groups/[divvyId]/me/permissions',stub1],
        ['groups/[divvyId]/invites',stub2],
        ['groups/[divvyId]/invites/list',stub3],
        ['groups/[divvyId]/invites/[inviteId]/revoke',stub4],
        ['groups/[divvyId]/invites/[inviteId]/resend',stub5],
        ['groups/[divvyId]/members/[userId]/remove',stub6],
      ]) {
        for(const method of ['GET','POST','PUT','PATCH','DELETE']) {
          const body=await check(await route[method](new Request('https://divvy.test/api/'+path,{method})),501);
          if(route===deleteAccount) assert.match(body.error,/contato@divvyapp\.online/);
        }
      }
    }
  } finally {
    if(previous===undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY=previous;
  }
});
test('painel de conta não promete exclusão ou saída coletiva sem implementação',()=>{
  const ui=readFileSync(new URL('../components/settings/DangerZone.tsx',import.meta.url),'utf8');
  assert.match(ui,/mailto:contato@divvyapp\.online/);
  assert.match(ui,/saída simultânea de todos os grupos está indisponível/);
  assert.doesNotMatch(ui,/fetch\(|Conta excluída|Excluir Definitivamente|logout\(/);
  const admin=readFileSync(new URL('../app/admin/requests/page.tsx',import.meta.url),'utf8');
  assert.match(admin,/consulta administrativa global de solicitações está indisponível/);
  assert.doesNotMatch(admin,/Nada pendente|fetch\(/);
});
