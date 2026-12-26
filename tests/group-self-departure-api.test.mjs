import { registerHooks } from 'node:module';
import assert from 'node:assert/strict';
import test from 'node:test';

const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (specifier === 'next/server') return next('next/server.js', context);
    if (specifier === '@/lib/supabase/server') {
      const mock = 'export async function expenseClient(){return globalThis.departureFixture.client()}';
      return next('data:text/javascript,' + encodeURIComponent(mock), context);
    }
    return next(specifier, context);
  },
});
const { GET, POST } = await import('../app/api/groups/leave/route.ts');
hooks.deregister();

const divvyId = '9a000000-1000-4000-8000-000000000001';
const userId = '9b000000-1000-4000-8000-000000000001';
const otherId = '9c000000-1000-4000-8000-000000000001';
const scope = { divvyId, userId };
const receipt = { ...scope, departed: true };
const base = 'https://divvy.test/api/groups/leave';
const get = (query = 'divvyId='+divvyId) => GET(new Request(base+'?'+query));
const post = (body = {divvyId}, headers = {}) => POST(new Request(base, {
  method:'POST', headers:{'content-type':'application/json', ...headers}, body:JSON.stringify(body),
}));

async function withFixture(options, run) {
  const calls = [];
  globalThis.departureFixture = {
    async client() {
      if (options.initFailure) throw new Error('segredo do provedor');
      return {
        auth: { getUser: async () => {
          if (options.authThrow) throw new Error('segredo do provedor');
          return options.auth ?? { data:{user:{id:userId}}, error:null };
        }},
        rpc: async (...args) => {
          calls.push(args);
          if (options.rpcThrow) throw new Error('segredo do banco');
          return options.rpc ?? {data:receipt,error:null};
        },
        from: () => { throw new Error('A rota não pode consultar ou remover diretamente.'); },
      };
    },
  };
  try { await run(calls); } finally { delete globalThis.departureFixture; }
}

async function result(response, status) {
  assert.equal(response.status,status);
  assert.equal(response.headers.get('cache-control'),'private, no-store');
  assert.equal(response.headers.get('x-content-type-options'),'nosniff');
  const body = await response.json();
  assert.equal(body.ok,status===200);
  if(status!==200) {
    assert.equal(typeof body.error,'string');
    assert(!JSON.stringify(body).includes('segredo'));
    assert.deepEqual(Object.keys(body).sort(),['error','ok']);
  }
  return body;
}

test('POST RPC único, normaliza UUID, ator da sessão; recibo exato',async()=>{
  await withFixture({},async(calls)=>{
    const body=await result(await post({divvyId:divvyId.toUpperCase(),userId:otherId}),200);
    assert.deepEqual(body,{ok:true,...scope,action:'left'});
    assert.deepEqual(calls,[['divvy_leave_group',{p_divvy_id:divvyId}]]);
  });
});

test('alias legado id é aceito, sem confundir grupos divergentes',async()=>{
  await withFixture({},async(calls)=>{
    await result(await post({id:divvyId}),200);
    await result(await post({id:otherId,divvyId}),400);
    await result(await post({id:divvyId.toUpperCase(),divvyId}),200);
    assert.deepEqual(calls,Array(2).fill(['divvy_leave_group',{p_divvy_id:divvyId}]));
  });
});

test('entrada inválida e origens cruzadas não invocam RPC',async()=>{
  await withFixture({},async(calls)=>{
    for(const body of [null,{},[],{divvyId:''},{divvyId:123},{divvyId:'grupo'},{divvyId:[divvyId]}])
      await result(await post(body),400);
    await result(await POST(new Request(base,{method:'POST',body:'{malformado'})),400);
    await result(await post({divvyId},{origin:'https://outro.test'}),403);
    await result(await post({divvyId},{origin:'null'}),403);
    await result(await post({divvyId},{'sec-fetch-site':'cross-site'}),403);
    for(const query of ['', 'divvyId=abc', 'divvyId='+divvyId+'&divvyId='+otherId])
      await result(await get(query),400);
    assert.deepEqual(calls,[]);
  });
});

for(const [name,options,status] of [
  ['sem usuário',{auth:{data:{user:null},error:null}},401],
  ['sessão ausente',{auth:{data:null,error:{name:'AuthSessionMissingError'}}},401],
  ['HTTP 401',{auth:{data:null,error:{status:401}}},401],
  ...['session_not_found','session_expired','refresh_token_not_found','invalid_jwt'].map(code=>[code,{auth:{data:null,error:{code}}},401]),
  ['indisponibilidade Auth',{auth:{data:null,error:{status:503,message:'segredo'}}},503],
  ['identidade malformada',{auth:{data:{user:{id:''}},error:null}},503],
  ['erro de inicialização',{initFailure:true},503],
  ['erro lançado pelo Auth',{authThrow:true},503],
]) {
  test('GET e POST: '+name,async()=>{
    await withFixture(options,async(calls)=>{
      await result(await get(),status);
      await result(await post(),status);
      assert.deepEqual(calls,[]);
    });
  });
}

for(const [code,status] of [
  ['42501',403],['P1510',400],['P1511',409],['55P03',409],['PGRST202',503],['42883',503],['42P01',503],['42703',503],['XX000',503], [undefined,503],
]) {
  test('GET e POST, falha RPC '+code,async()=>{
    await withFixture({rpc:{data:receipt,error:{code,message:'segredo'}}},async(calls)=>{
      await result(await get(),status);
      await result(await post(),status);
      assert.deepEqual(calls,[
        ['divvy_leave_group_status',{p_divvy_id:divvyId}],
        ['divvy_leave_group',{p_divvy_id:divvyId}],
      ]);
    });
  });
}

for(const data of [null, [], {...receipt,divvyId:otherId},{...receipt,userId:otherId},{...scope,departed:false},{...scope,departed:'true'},scope]) {
  test('POST não confirma recibo inválido '+JSON.stringify(data),async()=>{
    await withFixture({rpc:{data,error:null}},async(calls)=>{
      await result(await post(),503);
      assert.equal(calls.length,1);
    });
  });
}

for(const state of ['eligible','left','blocked']) {
  for(const reason of state==='blocked'?['owner','financial']:[undefined]) {
    test('GET consulta sem mutação: '+state+' '+reason,async()=>{
      await withFixture({rpc:{data:{...scope,state,...(reason?{reason}:{}),privateField:'discard'},error:null}},async(calls)=>{
        assert.deepEqual(await result(await get('divvyId='+divvyId.toUpperCase()),200),{
          ok:true,...scope,state,...(reason?{reason}:{}),
        });
        assert.deepEqual(calls,[['divvy_leave_group_status',{p_divvy_id:divvyId}]]);
      });
    });
  }
}

for(const data of [null,[],{...scope,state:'eligible',divvyId:otherId},{...scope,state:'left',userId:otherId},scope,{...scope,state:'unknown'},{...scope,state:'blocked'},{...scope,state:'blocked',reason:'unknown'},{...scope,state:'eligible',reason:'owner'}]) {
  test('GET não confirma situação por recibo inválido '+JSON.stringify(data),async()=>{
    await withFixture({rpc:{data,error:null}},async(calls)=>{
      await result(await get(),503);
      assert.equal(calls.length,1);
    });
  });
}

test('conexão interrompida sem confirmação: 503, nenhuma repetição automática',async()=>{
  await withFixture({rpcThrow:true},async(calls)=>{
    await result(await post(),503);
    assert.equal(calls.length,1);
    await result(await get(),503);
    assert.equal(calls.length,2);
  });
});
