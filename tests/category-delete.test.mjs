import { registerHooks } from 'node:module';
import assert from 'node:assert/strict';
import test from 'node:test';
const moduleUrl = text=>'data:text/javascript,'+encodeURIComponent(text);
const hooks=registerHooks({resolve(s,c,n) {
  if(s==='next/server') return n('next/server.js',c);
  if(s==='@/app/api/_utils/supabase') return n(moduleUrl('export const requireUser=async()=>globalThis.catalogAuth??{supabase:globalThis.categoryFixture,user:{id:"synthetic"}}'),c);
  if(s==='@/app/api/_utils/divvy') return n(moduleUrl('export const requireMemberOrCreator=async()=>globalThis.catalogPerm??{ok:true};export const slugify=x=>x'),c);
  if(s.startsWith('@/')) return n(new URL('../'+s.slice(2)+'.ts',import.meta.url).href,c);
  if(c.parentURL?.includes('/lib/')&&!c.parentURL.includes('node_modules')&&s.startsWith('./')&&!s.endsWith('.ts')&&!s.endsWith('.js')) return n(s+'.ts',c);
  return n(s,c);
}});
const {DELETE,PATCH,GET:item}=await import('../app/api/groups/[divvyId]/categories/[categoryId]/route.ts');
const {GET,POST}=await import('../app/api/groups/[divvyId]/categories/route.ts');
const {GET:periods}=await import('../app/api/groups/[divvyId]/periods/route.ts');
hooks.deregister();

const group='00000000-0000-0000-0000-000000000010', category='00000000-0000-0000-0000-000000000001';
const other='00000000-0000-0000-0000-000000000020', wrongId='00000000-0000-0000-0000-000000000002';
const row={id:category,divvyid:group,name:'Nova categoria',slug:'Nova categoria',color:null,icon:null,sortorder:0,isarchived:false};
const period={id:category,divvyid:group,status:'closed',period_from:'2026-12-01',period_to:'2026-12-10',closed_at:null,reopened_at:null,createdat:null};
const ctx={params:Promise.resolve({divvyId:group,categoryId:category})};
const request=(method,data)=>new Request('https://example.test',{method,body:data===undefined?undefined:JSON.stringify(data)});
const action=(handler,method,data,scope=ctx)=>handler(request(method,data),scope);

function fixture(options={}) {
  const {groupColumn='divvyid',updated='updatedat',created='createdat',result,listResult,probeError,probeThrow}=options;
  const cols=new Set(['id',groupColumn,updated,created,...(options.noSort?[]:['sortorder'])]);
  const queries=[];
  delete globalThis.catalogAuth;
  delete globalThis.catalogPerm;
  if(options.auth) globalThis.catalogAuth=options.auth;
  if(options.perm) globalThis.catalogPerm=options.perm;
  globalThis.categoryFixture={from(table) {
    assert(['expense_categories','divvy_periods'].includes(table));
    if(probeThrow) throw Error('database secret');
    const calls=[];queries.push({table,calls});
    const q={};
    for(const m of ['select','limit','delete','eq','update','order','insert']) q[m]=(...args)=>{calls.push([m,...args]);return q;};
    function receipt() {
      if(result!==undefined) return result;
      const patch=calls.find(c=>['insert','update'].includes(c[0]))?.[1]??{};
      const base={...row,[groupColumn]:group,...patch};
      if(groupColumn==='divvy_id') delete base.divvyid;
      return {data:base,error:null};
    }
    q.maybeSingle=async()=>receipt();q.single=async()=>receipt();
    q.then=resolve=>{
      const selection=calls.find(c=>c[0]==='select');
      if(table==='divvy_periods') return resolve(listResult??{data:[period],count:1,error:null});
      if(selection[1]==='*') return resolve(listResult??{data:[{...row,[groupColumn]:group}],count:1,error:null});
      if(probeError) return resolve({error:probeError});
      if(options.probeResult!==undefined) return resolve(options.probeResult);
      const missing=selection[1].split(',').find(c=>!cols.has(c));
      return resolve(missing ? {error:{code:options.schemaCode??'42703',message:options.schemaCode==='PGRST204'?`Could not find the '${missing}' column of 'expense_categories' in the schema cache`:`column expense_categories.${missing} does not exist`}} : {data:[],error:null});
    };
    return q;
  }};
  return queries;
}
async function checked(response,status) {
  assert.equal(response.status,status);
  assert.equal(response.headers.get('cache-control'),'private, no-store');
  assert.equal(response.headers.get('x-content-type-options'),'nosniff');
  const data=await response.json();
  assert.equal(data.ok,status===200);
  assert.doesNotMatch(JSON.stringify(data),/database secret/);
  return data;
}
const last=qs=>qs.at(-1).calls;
const writes=qs=>qs.flatMap(x=>x.calls).filter(c=>['insert','update','delete'].includes(c[0]));
for(const [result,status] of [
  [{data:row,error:null},200],[{data:null,error:null},404],[{data:null,error:{message:'database secret'}},503],
  [{data:{...row,id:wrongId},error:null},503],[{data:{...row,divvyid:other},error:null},503],
  [{data:{...row,divvy_id:other},error:null},503],
]) test('exclusão confere retorno e escopo: HTTP '+status,async()=>{
  const qs=fixture({result});
  await checked(await action(DELETE,'DELETE'),status);
  assert.deepEqual(last(qs),[['delete'],['eq','divvyid',group],['eq','id',category],['select','*']]);
  assert.equal(writes(qs).length,1);
});
for(const [groupColumn,updated,schemaCode] of [['divvyid','updatedat','42703'],['divvy_id','updated_at','PGRST204']]) {
  test('edição de categoria: '+groupColumn+'/'+updated,async()=>{
    const qs=fixture({groupColumn,updated,schemaCode});
    await checked(await action(PATCH,'PATCH',{color:'#112233'}),200);
    const [[op,payload],...tail]=last(qs);
    assert.equal(op,'update');
    assert.deepEqual(Object.keys(payload).sort(),['color',updated].sort());
    assert(!Number.isNaN(Date.parse(payload[updated])));
    assert.deepEqual(tail,[['eq',groupColumn,group],['eq','id',category],['select','*']]);
    assert.equal(writes(qs).length,1);
  });
}
test('variantes incompletas não provocam consulta alternativa ou escrita',async()=>{
  for(const [options,handler,method,data] of [
    [{groupColumn:'absent'},GET,'GET'],[{created:'absent'},GET,'GET'],
    [{noSort:true},GET,'GET'],[{updated:'absent'},PATCH,'PATCH',{color:null}]
  ]) {
    const qs=fixture(options);
    await checked(await action(handler,method,data),503);
    assert.equal(writes(qs).length,0);
    assert(qs.every(q=>q.table==='expense_categories'));
  }
});
test('lista categorias com contagem e escopo exatos, ordenação estável',async()=>{
  const qs=fixture();
  assert.deepEqual((await checked(await action(GET,'GET'),200)).categories,[row]);
  assert.deepEqual(last(qs),[['select','*',{count:'exact'}],['eq','divvyid',group],
    ['order','sortorder',{ascending:true}],['order','createdat',{ascending:true}],['order','id',{ascending:true}],['limit',1000]]);
});
test('lista mantém variante divvy_id e created_at apenas quando coluna em falta é explícita',async()=>{
  const old={...row,divvyid:undefined,divvy_id:group};
  const qs=fixture({groupColumn:'divvy_id',created:'created_at',listResult:{data:[old],count:1,error:null}});
  const {categories}=await checked(await action(GET,'GET'),200);
  assert.equal(categories[0].divvy_id,group);assert.deepEqual(last(qs).filter(c=>c[0]==='eq'),[['eq','divvy_id',group]]);
});
test('item GET exato, ausente e estrangeiro sem falso sucesso',async()=>{
  for(const [result,status] of [
    [{data:row,error:null},200],[{data:null,error:null},404],[{data:{...row,divvyid:other},error:null},503],
    [{data:{...row,id:wrongId},error:null},503],[{data:null,error:{message:'database secret'}},503]
  ]) {
    const qs=fixture({result});await checked(await action(item,'GET'),status);assert.equal(writes(qs).length,0);
  }
});
test('cria categoria sem sobrescrever ordenação padrão nem enviar colunas inexistentes',async()=>{
  const qs=fixture();
  await checked(await action(POST,'POST',{name:'Nova categoria'}),200);
  assert.deepEqual(last(qs),[['insert',{divvyid:group,name:'Nova categoria',slug:'Nova categoria',icon:null,color:null,isarchived:false}],['select','*']]);
  assert.equal(writes(qs).length,1);
});
test('rejeita ordenação e tipos inválidos antes de consultar catálogos ou gravar',async()=>{
  const qs=fixture();
  for(const [handler,method] of [[POST,'POST'],[PATCH,'PATCH']]) {
    for(const data of [{sortorder:2147483648},{sortorder:-2147483649},{sortorder:'1'},{sortorder:1.2},{sortorder:null},{isarchived:'false'},{color:45}]) {
      await checked(await action(handler,method,{name:'Categoria fictícia',...data}),400);
    }
    await checked(await handler(new Request('https://example.test',{method,body:'{bad'}),ctx),400);
  }
  assert.deepEqual(qs,[]);
});
test('edição usa booleano literal, criação mantém categoria ativa',async()=>{
  const qs=fixture();
  await checked(await action(PATCH,'PATCH',{isarchived:false,sortorder:-2147483648}),200);
  assert.equal(last(qs)[0][1].isarchived,false);
  assert.equal(last(qs)[0][1].sortorder,-2147483648);
  await checked(await action(POST,'POST',{name:'Categoria',isarchived:true,sortorder:2147483647}),200);
  assert.equal(last(qs)[0][1].isarchived,false);
  assert.equal(last(qs)[0][1].sortorder,2147483647);
});
for(const error of [{code:'42501',message:'database secret'},{code:'42P01',message:'relation expense_categories does not exist'},
 {code:'42703',message:'column unrelated does not exist (divvyid)'},{code:'42703'},{code:'PGRST204',message:'schema unknown'}, {message:'database secret'}]) {
  test('sondagem falha sem recorrer a tabela legada: '+JSON.stringify(error),async()=>{
    for(const [handler,method,data] of [[GET,'GET'],[item,'GET'],[POST,'POST',{name:'X'}],[PATCH,'PATCH',{color:null}],[DELETE,'DELETE']]) {
      const qs=fixture({probeError:error});
      await checked(await action(handler,method,data),503);
      assert.equal(qs.length,1);assert.equal(writes(qs).length,0);
    }
  });
}
test('resposta de sondagem inválida impede uma mutação',async()=>{
  for(const probeResult of [{},{error:null,data:null},{error:null,data:[row,row]},
    {error:null,data:[{...row,divvyid:other}]},{error:null,data:[{id:123,divvyid:group}]}]) {
    const qs=fixture({probeResult});
    await checked(await action(POST,'POST',{name:'Nova categoria'}),503);
    assert.equal(writes(qs).length,0);
  }
  const qs=fixture({probeResult:{error:null,data:[{id:category,divvyid:group}]}});
  await checked(await action(POST,'POST',{name:'Nova categoria'}),200);
  assert.equal(writes(qs).length,1);
});
for(const [code,status] of [['23505',409],['23503',409],['55P03',409],['42501',403],['42703',503]]) {
  test('mutação falha sem repetir: '+code,async()=>{
    for(const [handler,method,data] of [[POST,'POST',{name:'X'}],[PATCH,'PATCH',{color:null}],[DELETE,'DELETE']]) {
      const qs=fixture({result:{data:null,error:{code,message:'database secret'}}});
      await checked(await action(handler,method,data),status);
      assert.equal(writes(qs).length,1);
    }
  });
}
test('POST ou PATCH não confirma zero, alteração divergente ou escopo divergente',async()=>{
  for(const result of [{data:null,error:null},{data:{...row,divvy_id:other},error:null},{data:{...row,color:'#badbad'},error:null}]) {
    const qs=fixture({result});await checked(await action(POST,'POST',{name:'Nova categoria'}),503);assert.equal(writes(qs).length,1);
  }
  for(const [result,status] of [[{data:null,error:null},404],[{data:row,error:null},503],[{data:{...row,id:wrongId,color:'#112233'},error:null},503]]) {
    const qs=fixture({result});await checked(await action(PATCH,'PATCH',{color:'#112233'}),status);assert.equal(writes(qs).length,1);
  }
});
for(const [name,listResult] of [
  ['partial',{data:[row],count:2,error:null}],['missing count',{data:[],error:null}],
  ['null',{data:null,count:0,error:null}],['noninteger count',{data:[],count:.5,error:null}],
  ['negative count',{data:[],count:-1,error:null}],['cap',{data:Array(1001).fill(row),count:1001,error:null}],
  ['error',{data:null,error:{message:'database secret'}}],['duplicates',{data:[row,row],count:2,error:null}],
  ['foreign group',{data:[{...row,divvyid:other}],count:1,error:null}],
  ['conflicting alias',{data:[{...row,divvy_id:other}],count:1,error:null}],
  ...Object.entries({id:'bad',name:' ',slug:1,color:1,icon:1,isarchived:null,sortorder:2147483648})
    .map(([key,value])=>[key,{data:[{...row,[key]:value}],count:1,error:null}]),
]) test('catálogo não apresenta lista parcial: '+name,async()=>{
  const qs=fixture({listResult});
  await checked(await action(GET,'GET'),503);assert.equal(writes(qs).length,0);
});
test('zero confirmado e sortorder nulo válido',async()=>{
  fixture({listResult:{data:[],count:0,error:null}});assert.deepEqual((await checked(await action(GET,'GET'),200)).categories,[]);
  fixture({listResult:{data:[{...row,sortorder:null}],count:1,error:null}});await checked(await action(GET,'GET'),200);
});
test('autenticação, grupo e categoria inválidos não consultam dados',async()=>{
  for(const [options,status] of [[{auth:{error:Response.json({},{status:401})}},401],[{auth:{error:Response.json({},{status:500})}},503],
    [{perm:{ok:false,error:Response.json({},{status:403})}},403],[{perm:{ok:false,error:Response.json({},{status:404})}},404],
    [{perm:{ok:false,error:Response.json({},{status:503})}},503]]) {
    for(const [handler,method] of [[GET,'GET'],[item,'GET'],[POST,'POST'],[PATCH,'PATCH'],[DELETE,'DELETE'],[periods,'GET']]) {
      const qs=fixture(options);await checked(await action(handler,method),status);assert.deepEqual(qs,[]);
    }
  }
  for(const [handler,method] of [[GET,'GET'],[item,'GET'],[POST,'POST'],[PATCH,'PATCH'],[DELETE,'DELETE'],[periods,'GET']]) {
    const qs=fixture();await checked(await action(handler,method,undefined,{params:Promise.resolve({divvyId:'invalid',categoryId:category})}),400);assert.deepEqual(qs,[]);
  }
  for(const [handler,method] of [[item,'GET'],[PATCH,'PATCH'],[DELETE,'DELETE']]) {
    const qs=fixture();await checked(await action(handler,method,undefined,{params:Promise.resolve({divvyId:group,categoryId:'invalid'})}),400);assert.deepEqual(qs,[]);
  }
});
test('falha de transporte na sondagem não repete',async()=>{
  for(const [handler,method,data] of [[GET,'GET'],[item,'GET'],[POST,'POST',{name:'X'}],[PATCH,'PATCH',{color:null}],[DELETE,'DELETE'],[periods,'GET']]) {
    fixture({probeThrow:true});await checked(await action(handler,method,data),503);
  }
});
test('períodos leem apenas tabela canônica guardada, validam datas e contagem',async()=>{
  const qs=fixture();
  const {periods:data}=await checked(await action(periods,'GET'),200);
  assert.equal(data[0].id,period.id);assert.equal(data[0].divvyid,group);
  assert.equal(qs.length,1);assert.equal(qs[0].table,'divvy_periods');
  assert.deepEqual(last(qs),[['select','id,divvyid,period_from,period_to,status,closed_at,reopened_at,createdat',{count:'exact'}],
   ['eq','divvyid',group],['order','closed_at',{ascending:false}],['order','createdat',{ascending:false}],['order','id',{ascending:false}],['limit',1000]]);
  fixture({listResult:{data:[],count:0,error:null}});assert.deepEqual((await checked(await action(periods,'GET'),200)).periods,[]);
});
for(const [name,listResult] of [
  ['missing table',{data:null,count:null,error:{code:'42P01'}}],['partial',{data:[period],count:2,error:null}],
  ['foreign',{data:[{...period,divvyid:other}],count:1,error:null}],
  ['contradictory alias',{data:[{...period,divvy_id:other}],count:1,error:null}],
  ['alternate only',{data:[{...period,divvyid:null,divvy_id:group}],count:1,error:null}],
  ['duplicate',{data:[period,period],count:2,error:null}],
  ['status',{data:[{...period,status:'invalid'}],count:1,error:null}],
  ['days',{data:[{...period,period_to:'2026-02-30'}],count:1,error:null}],
]) test('períodos sem resposta falsa: '+name,async()=>{
  const qs=fixture({listResult});await checked(await action(periods,'GET'),503);assert.equal(qs.length,1);
});
