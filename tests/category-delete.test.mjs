import { registerHooks } from 'node:module';
import assert from 'node:assert/strict';
import test from 'node:test';

const moduleUrl = (text) => 'data:text/javascript,' + encodeURIComponent(text);
const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (specifier === 'next/server') return next('next/server.js', context);
    if (specifier === '@/app/api/_utils/supabase') {
      return next(moduleUrl('export const requireUser = async () => ({supabase: globalThis.categoryFixture, user: {id: "synthetic"}})'), context);
    }
    if (specifier === '@/app/api/_utils/divvy') {
      return next(moduleUrl('export const requireMemberOrCreator = async () => ({ok:true}); export const slugify = x => x'), context);
    }
    if (specifier === '@/lib/category-input') {
      return next(new URL('../lib/category-input.ts', import.meta.url).href, context);
    }
    if (specifier === '@/app/api/_utils/categories-schema') {
      return next(new URL('../app/api/_utils/categories-schema.ts', import.meta.url).href, context);
    }
    return next(specifier, context);
  },
});
const { DELETE, PATCH } = await import('../app/api/groups/[divvyId]/categories/[categoryId]/route.ts');
const { GET, POST } = await import('../app/api/groups/[divvyId]/categories/route.ts');
hooks.deregister();

function fixture({groupColumn='divvyid', updated='updatedat', created='createdat', result={data:{id:'category'},error:null}}={}) {
  const queries = [];
  const columns = new Set(['id',groupColumn,updated,created,'sortorder']);
  globalThis.categoryFixture = {
    from(table) {
      const calls = [];
      queries.push({table,calls});
      const q = {};
      for (const m of ['select','limit','delete','eq','update','order','insert']) {
        q[m]=(...args)=>{calls.push([m,...args]);return q;};
      }
      q.maybeSingle=async()=>result;
      q.single=async()=>result;
      q.then=(resolve)=>{
        const select=calls.find(x=>x[0]==='select')?.[1];
        const bad=calls.some(x=>x[0]==='limit') && (!select.split(',').every(x=>columns.has(x)));
        return resolve(bad?{error:{code:'42703'}}:{data:[],error:null});
      };
      return q;
    },
  };
  return queries;
}

const ctx = {params:Promise.resolve({divvyId:'group',categoryId:'category'})};
const request = (method, data) => new Request('https://example.test', {method, body:data?JSON.stringify(data):undefined});

for (const [result, status] of [
  [{data:{id:'category'},error:null},200],
  [{data:null,error:null},404],
  [{data:null,error:{message:'erro simulado'}},500],
]) {
  test('exclusão de categoria: HTTP ' + status, async()=>{
    const queries=fixture({result});
    try {
      const response=await DELETE(request('DELETE'),ctx);
      assert.equal(response.status,status);
      assert.equal((await response.json()).ok,status===200);
      assert.deepEqual(queries.at(-1).calls,[
        ['delete'],['eq','divvyid','group'],['eq','id','category'],['select','id'],
      ]);
    } finally { delete globalThis.categoryFixture; }
  });
}

for (const [groupColumn, updated, status, result] of [
  ['divvyid','updatedat',200,undefined],
  ['divvy_id','updated_at',200,undefined],
  ['divvyid','updatedat',404,{data:null,error:null}],
]) {
  test('edição de categoria: '+groupColumn+'/'+updated+' HTTP '+status,async()=>{
    const queries=fixture({groupColumn,updated,result});
    try {
      const response=await PATCH(request('PATCH',{color:'#112233'}),ctx);
      assert.equal(response.status,status);
      assert.equal((await response.json()).ok,status===200);
      const [[op,payload],...tail]=queries.at(-1).calls;
      assert.equal(op,'update');
      assert.deepEqual(Object.keys(payload).sort(), ['color',updated].sort());
      assert(!Number.isNaN(Date.parse(payload[updated])));
      assert.deepEqual(tail,[['eq',groupColumn,'group'],['eq','id','category'],['select','*']]);
    } finally { delete globalThis.categoryFixture; }
  });
}

test('lista categorias usando a coluna real de grupo e data',async()=>{
  const queries=fixture();
  try {
    assert.equal((await GET(request('GET'),ctx)).status,200);
    assert.deepEqual(queries.at(-1).calls,[
      ['select','*'],['eq','divvyid','group'],['order','sortorder',{ascending:true}],['order','createdat',{ascending:true}],
    ]);
  } finally { delete globalThis.categoryFixture; }
});

test('cria categoria sem sobrescrever ordenação padrão ou enviar colunas inexistentes',async()=>{
  const queries=fixture();
  try {
    assert.equal((await POST(request('POST',{name:'Nova categoria'}),ctx)).status,200);
    assert.deepEqual(queries.at(-1).calls,[
      ['insert',{divvyid:'group',name:'Nova categoria',slug:'Nova categoria',icon:null,color:null,isarchived:false}],['select','*'],
    ]);
    assert.equal(queries.flatMap(x=>x.calls).filter(x=>x[0]==='insert').length,1);
  } finally { delete globalThis.categoryFixture; }
});

test('rejeita ordenação e tipos inválidos antes de consultar ou gravar',async()=>{
  const calls=fixture();
  try {
    for (const [handler,method] of [[POST,'POST'],[PATCH,'PATCH']]) {
      for(const data of [{sortorder:2147483648},{sortorder:-2147483649},{sortorder:'1'},{sortorder:1.2},{sortorder:null},{isarchived:'false'},{color:45}]) {
        const response=await handler(request(method,{name:'Categoria fictícia',...data}),ctx);
        assert.equal(response.status,400);
        assert.equal((await response.json()).ok,false);
      }
      const malformed=await handler(new Request('https://example.test',{method,body:'{bad'}),ctx);
      assert.equal(malformed.status,400);
    }
    assert.deepEqual(calls,[]);
  } finally { delete globalThis.categoryFixture; }
});

test('edição supõe booleano literal, criação mantém categoria ativa',async()=>{
  const calls=fixture();
  try {
    assert.equal((await PATCH(request('PATCH',{isarchived:false,sortorder:-2147483648}),ctx)).status,200);
    assert.equal(calls.at(-1).calls[0][1].isarchived,false);
    assert.equal(calls.at(-1).calls[0][1].sortorder,-2147483648);
    assert.equal((await POST(request('POST',{name:'Categoria',isarchived:true,sortorder:2147483647}),ctx)).status,200);
    assert.equal(calls.at(-1).calls[0][1].isarchived,false);
    assert.equal(calls.at(-1).calls[0][1].sortorder,2147483647);
  } finally { delete globalThis.categoryFixture; }
});
