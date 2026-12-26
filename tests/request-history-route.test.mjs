import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import test from 'node:test';
const hook=registerHooks({ resolve(s,c,n) {
  if(s==='next/server')return n('next/server.js',c);
  if(s==='@/app/api/_utils/supabase')return n('data:text/javascript,export const requireUser=async()=>globalThis.requestFixture;',c);
  if(s==='@/app/api/_utils/requestListing')return n(new URL('../app/api/_utils/requestListing.ts',import.meta.url).href,c);
  if(s==='@/app/api/_utils/removalDecision')return n(new URL('../app/api/_utils/removalDecision.ts',import.meta.url).href,c);
  return n(s,c);
}});
const {GET:history}=await import('../app/api/groups/[divvyId]/requests/route.ts');
const {GET:pending}=await import('../app/api/groups/[divvyId]/removal-requests/route.ts');
hook.deregister();
const group='00000000-0000-0000-0000-000000000010', actor='00000000-0000-0000-0000-000000000001';
const target='00000000-0000-0000-0000-000000000002', id='00000000-0000-0000-0000-000000000003';
const row={id,divvyid:group,type:'remove_member',status:'pending',requested_by:actor,target_userid:target,
 reason:null,createdat:'2026-12-24T15:00:00Z',note:null,decided_by:null,decidedat:null,updatedat:null,receipt_verified:true};
const profiles=[{id:actor,email:'actor@example.invalid'}];
const request = (action=history, scope=group) => action(new Request('https://example.test/requests'), {params:Promise.resolve({divvyId:scope})});
function setup(options={}) {
  const calls=[];
  let rpcIndex=0;
  globalThis.requestFixture=options.auth??{user:{id:actor},supabase:{
    async rpc(name,args) {
      calls.push(['rpc',name,args]);
      if(options.rpcThrow) throw Error('private provider detail');
      return options.admin?.[rpcIndex++]??{data:true,error:null};
    },
    from(table){
      calls.push(['from',table]);
      if(options.throw) throw Error('private provider detail');
      assert(['divvy_requests','userprofiles'].includes(table));
      const q={};
      for(const method of ['select','eq','order','limit','in']) q[method]=(...args)=>{calls.push([method,...args]);return q;};
      q.then=resolve=>resolve(table==='divvy_requests'
        ? options.rows??{data:[row],count:1,error:null}
        : options.profiles??{data:profiles,count:1,error:null});
      return q;
    },
  }};
  return calls;
}
async function checked(response,status) {
  assert.equal(response.status,status);
  assert.equal(response.headers.get('cache-control'),'private, no-store');
  const data=await response.json();
  assert.equal(data.ok,status===200);
  if(status!==200) {
    assert(!('requests' in data));
    assert.doesNotMatch(data.error,/private provider detail/);
  }
  return data;
}
const adminCall=['rpc','is_divvy_admin_or_creator',{p_divvy_id:group}];

test('admin: consulta história canônica uma vez com contagem e escopo; legado preservado',async()=>{
  const legacy={...row,id:target,status:'rejected',receipt_verified:false};
  const calls=setup({rows:{data:[{...row,unexpected:'private provider detail'},legacy],count:2,error:null}});
  assert.deepEqual((await checked(await request(),200)).requests,[row,legacy]);
  assert.deepEqual(calls.filter(c=>c[0]==='rpc'),[adminCall,adminCall]);
  assert.deepEqual(calls.filter(c=>c[0]==='from'),[['from','divvy_requests']]);
  assert.deepEqual(calls.filter(c=>c[0]==='eq'),[['eq','divvyid',group]]);
  assert.deepEqual(calls.filter(c=>c[0]==='order'),[['order','createdat',{ascending:false}],['order','id',{ascending:false}]]);
  assert.deepEqual(calls.find(c=>c[0]==='select')[2],{count:'exact'});
  assert.deepEqual(calls.find(c=>c[0]==='limit'),['limit',1000]);
});
test('fila pendente: filtros canônicos e emails somente de IDs esperados; perfil invisível fica nulo',async()=>{
  const calls=setup();
  assert.deepEqual((await checked(await request(pending),200)).requests,[{
    id,requestedby:actor,targetuserid:target,reason:null,status:'pending',createdat:row.createdat,
    requestedbyemail:'actor@example.invalid',targetuseremail:null
  }]);
  assert.deepEqual(calls.filter(c=>c[0]==='eq'),[['eq','divvyid',group],['eq','type','remove_member'],['eq','status','pending']]);
  assert.deepEqual(calls.filter(c=>c[0]==='from'),[['from','divvy_requests'],['from','userprofiles']]);
  assert.deepEqual(calls.find(c=>c[0]==='in'),['in','id',[actor,target]]);
  assert.deepEqual(calls.filter(c=>c[0]==='rpc'),[adminCall,adminCall]);
});
test('perfil ausente, nulo e outro perfil conhecido não fabricam emails',async()=>{
  setup({profiles:{data:[{id:actor,email:null},{id:target,email:'target@example.invalid'}],count:2,error:null}});
  const a=(await checked(await request(pending),200)).requests[0];
  assert.equal(a.requestedbyemail,null);
  assert.equal(a.targetuseremail,'target@example.invalid');
  setup({profiles:{data:[],count:0,error:null}});
  const b=(await checked(await request(pending),200)).requests[0];
  assert.equal(b.requestedbyemail,null);
  assert.equal(b.targetuseremail,null);
});
test('lista vazia só confirma com contagem zero e sem consultas a perfis',async()=>{
  for(const action of [history,pending]) {
    const calls=setup({rows:{data:[],count:0,error:null}});
    assert.deepEqual((await checked(await request(action),200)).requests,[]);
    assert.deepEqual(calls.filter(c=>c[0]==='from'),[['from','divvy_requests']]);
  }
});
test('membro comum ou ex-integrante nunca recebe lista geral ou fila administrativa',async()=>{
  for(const action of [history,pending]) {
    const calls=setup({admin:[{data:false,error:null}]});
    await checked(await request(action),403);
    assert.deepEqual(calls,[adminCall]);
  }
});
test('perda de papel após leitura não retorna lista parcial de recibos próprios',async()=>{
  for(const action of [history,pending]) {
    const calls=setup({admin:[{data:true,error:null},{data:false,error:null}]});
    await checked(await request(action),403);
    assert.equal(calls.filter(c=>c[0]==='rpc').length,2);
  }
});
for(const [name,options,status] of [
  ['sem sessão',{auth:{error:Response.json({ok:false},{status:401})}},401],
  ['auth indisponível',{auth:{error:Response.json({ok:false},{status:500})}},503],
  ['helper falha',{admin:[{data:null,error:{code:'42501'}}]},503],
  ['helper malformado',{admin:[{data:'true',error:null}]},503],
  ['helper após leitura falha',{admin:[{data:true,error:null},{data:null,error:{code:'42501'}}]},503],
  ['transporte helper',{rpcThrow:true},503],
  ['transporte consulta',{throw:true},503],
  ['relação ausente',{rows:{data:null,count:null,error:{code:'42P01'}}},503],
  ['coluna ausente',{rows:{data:null,count:null,error:{code:'42703'}}},503],
  ['RLS falha',{rows:{data:null,count:null,error:{code:'42501'}}},503],
  ['contagem ausente',{rows:{data:[],count:null,error:null}},503],
  ['retorno não listado',{rows:{data:null,count:0,error:null}},503],
  ['contagem fracionária',{rows:{data:[row],count:1.5,error:null}},503],
  ['contagem negativa',{rows:{data:[],count:-1,error:null}},503],
  ['parcial',{rows:{data:[row],count:2,error:null}},503],
  ['cap',{rows:{data:Array(1001).fill(row),count:1001,error:null}},503],
  ['duplicado',{rows:{data:[row,row],count:2,error:null}},503],
  ['foreign',{rows:{data:[{...row,divvyid:target}],count:1,error:null}},503],
  ...Object.entries({id:'bad',requested_by:'bad',target_userid:'bad',type:'',status:null,reason:42,
    createdat:42,note:42,decided_by:'bad',decidedat:42,updatedat:42,receipt_verified:'true'})
    .map(([key,value])=>[key,{rows:{data:[{...row,[key]:value}],count:1,error:null}},503]),
]) test('sem lista fictícia: '+name,async()=>{
  for(const action of [history,pending]) {
    const calls=setup(options);
    await checked(await request(action),status);
    assert(calls.filter(c=>c[0]==='from'&&c[1]==='divvy_requests').length<=1);
    assert(!calls.some(c=>c[0]==='from'&&c[1]==='requests'));
  }
});
for(const [key,value] of [['type','other'],['status','approved']]) test('fila não aceita filtro divergente: '+key,async()=>{
  setup({rows:{data:[{...row,[key]:value}],count:1,error:null}});
  await checked(await request(pending),503);
});
for(const [name,profileRows] of [
  ['erro',{data:null,count:null,error:{code:'42501'}}],['parcial',{data:profiles,count:2,error:null}],
  ['foreign',{data:[{id,email:'forged@example.invalid'}],count:1,error:null}],
  ['duplicata',{data:[profiles[0],profiles[0]],count:2,error:null}],
  ['inválido',{data:[{id:actor,email:42}],count:1,error:null}],
  ['ID inválido',{data:[{id:123,email:null}],count:1,error:null}],
]) test('não consulta tabela de perfis alternativa nem retorna email incorreto: '+name,async()=>{
  const calls=setup({profiles:profileRows});
  await checked(await request(pending),503);
  assert.deepEqual(calls.filter(c=>c[0]==='from'),[['from','divvy_requests'],['from','userprofiles']]);
});
test('grupo inválido não consulta permissões',async()=>{
  for(const action of [history,pending]) {
    const calls=setup();
    await checked(await request(action,'invalid'),400);
    assert.deepEqual(calls,[]);
  }
});
