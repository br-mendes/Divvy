import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import test from 'node:test';
import { expenseCsvFilename, expenseCsvHeader, expenseCsvLine, exportPeriod } from '../lib/expenseCsv.ts';

const hooks = registerHooks({
  resolve(specifier, ctx, next) {
    if (specifier === '@/lib/supabase/server') {
      return next('data:text/javascript,export const expenseClient = async () => globalThis.divvyCsvFixture', ctx);
    }
    if (specifier === '@/lib/recurrence') {
      return next('data:text/javascript,export const uuid = s => s === "12345678-1234-1234-1234-123456789abc"', ctx);
    }
    if (specifier === '@/lib/expenseCsv') {
      return next(fileURLToPath(new URL('../lib/expenseCsv.ts', import.meta.url)), ctx);
    }
    return next(specifier, ctx);
  },
});
const { GET } = await import('../app/api/groups/[divvyId]/expenses/export.csv/route.ts');
hooks.deregister();

const group = '12345678-1234-1234-1234-123456789abc';
const row = { id:'001', date:'2026-12-14', description:'Café; "mesa"\nlivre', category:'Viagem', amount:12.05, currency:'BRL', locked:true };
const request = (query='', id=group) => GET(new Request('https://example.test/export.csv'+query), {params:Promise.resolve({divvyId:id})});

function stub({signedIn=true, member=true, rows=[], counts, readPage, verbose=false}={}) {
  const calls=[];
  let countReads=0;
  globalThis.divvyCsvFixture={
    auth:{getUser:async()=>({data:{user:signedIn?{id:'member-1'}:null}})},
    from(table) {
      const call={table,clauses:[]};
      calls.push(call);
      const query={};
      for (const method of ['select','eq','gte','lte','gt','order','limit']) {
        query[method]=(...args)=>{call.clauses.push([method,...args]);return query;};
      }
      query.maybeSingle=async()=>({data:member?{user_id:'member-1'}:null,error:null});
      query.then=resolve=>{
        let list=rows;
        const clause=(method,column)=>call.clauses.find(x=>x[0]===method&&x[1]===column)?.[2];
        assert.equal(clause('eq','divvyid'),group);
        const lo=clause('gte','date'),hi=clause('lte','date'),cursor=clause('gt','id');
        if(lo)list=list.filter(x=>x.date>=lo);
        if(hi)list=list.filter(x=>x.date<=hi);
        if(call.clauses.find(x=>x[0]==='select')[2]?.head){
          return resolve({error:null,count:counts ? counts[countReads++] : list.length});
        }
        if(cursor)list=list.filter(x=>x.id>cursor);
        const limit=call.clauses.find(x=>x[0]==='limit')[1];
        resolve({error:null,data:readPage ? readPage() : list.slice(0,verbose?Math.min(limit,100):limit)});
      };
      return query;
    },
  };
  return calls;
}

test('CSV abre em planilhas pt-BR, mantém acentos e escapa texto sem interpretar fórmulas',()=>{
  assert.equal(expenseCsvHeader.charCodeAt(0),0xfeff);
  assert.equal(expenseCsvLine(row),'"2026-12-14";"Café; ""mesa""\nlivre";"Viagem";12,05;"BRL";"Sim";"001"\r\n');
  for(const value of ['=texto',' +texto','\ttexto','\rtexto','\u200f@texto','＝texto','-texto']){
    const csv=expenseCsvLine({...row, description:value});
    assert.ok(csv.includes(';"\''+value+'";'));
  }
  assert.match(expenseCsvLine({...row,amount:'-10.1'}),/;-10,10;/);
  assert.throws(()=>expenseCsvLine({...row,amount:'2;outro'}));
});

test('limites inclusivos, recortes abertos e datas ambíguas',()=>{
  const period=(q)=>exportPeriod(new URLSearchParams(q));
  assert.deepEqual(period(''),{from:null,to:null});
  assert.deepEqual(period('from=2024-02-29&to=2024-02-29'),{from:'2024-02-29',to:'2024-02-29'});
  assert.deepEqual(period('to=2026-01-01'),{from:null,to:'2026-01-01'});
  for(const q of ['from=2026-02-29','from=2026-12-02&to=2026-12-01','from=2026-1-1','from=2026-01-01&from=2026-02-01','from=0000-01-01'])assert.equal(period(q),null);
});

test('rota bloqueia visitante e não membro antes de tocar nas despesas',async()=>{
  const anonymous=stub({signedIn:false});
  assert.equal((await request()).status,401);
  assert.deepEqual(anonymous,[]);
  const outsider=stub({member:false});
  const result=await request();
  assert.equal(result.status,403);
  assert.match(result.headers.get('cache-control'),/private, no-store/);
  assert.deepEqual(outsider.map(x=>x.table),['divvy_members']);
  assert.deepEqual(outsider[0].clauses.slice(1),[['eq','divvy_id',group],['eq','user_id','member-1']]);
});

test('rota entrega anexo filtrado, sem truncar a segunda página',async()=>{
  const rows=Array.from({length:202},(_,i)=>({...row,id:String(i).padStart(3,'0'),date:i===0?'2026-12-13':'2026-12-14',description:'Linha '+i}));
  const calls=stub({rows,verbose:true});
  const result=await request('?from=2026-12-14&to=2026-12-14');
  assert.equal(result.status,200);
  assert.match(result.headers.get('content-disposition'),/^attachment;/);
  assert.match(result.headers.get('content-type'),/^text\/csv/);
  const csv=await result.text();
  assert.equal(csv.trimEnd().split('\r\n').length,202);
  assert.doesNotMatch(csv,/Linha 0"/);
  assert.match(csv,/Linha 201"/);
  assert.ok(calls.some(x=>x.clauses.some(y=>y[0]==='gt')));
});

test('rota não retorna arquivo parcial nem mistura período inválido',async()=>{
  stub({rows:[row],counts:[1,2]});
  assert.equal((await request()).status,503);
  stub({counts:[5001]});
  assert.equal((await request()).status,413);
  stub();
  assert.equal((await request('?from=2026-02-30')).status,400);
  assert.equal((await request('','invalid')).status,400);
});

test('arquivo CSV identifica o período sem mudar o nome de uma exportação sem filtro', async () => {
  const name = 'divvy-despesas-' + group;
  assert.equal(expenseCsvFilename(group.toUpperCase(), {from:null,to:null}), name+'.csv');
  assert.equal(expenseCsvFilename(group, {from:'2026-01-01',to:null}), name+'-2026-01-01_a_fim.csv');
  assert.equal(expenseCsvFilename(group, {from:null,to:'2026-02-01'}), name+'-inicio_a_2026-02-01.csv');
  stub({rows:[row]});
  const from = await request('?from=2026-12-14&to=2026-12-15');
  const to = await request('?from=2026-12-13&to=2026-12-15');
  assert.equal(from.headers.get('content-disposition'), 'attachment; filename="'+name+'-2026-12-14_a_2026-12-15.csv"');
  assert.equal(to.headers.get('content-disposition'), 'attachment; filename="'+name+'-2026-12-13_a_2026-12-15.csv"');
  const bad = await request('?to=2026-02-30');
  assert.equal(bad.status,400);
  assert.equal(bad.headers.get('content-disposition'),null);
});

test('CSV refuses malformed counts and pages instead of emitting an incomplete attachment', async () => {
  const assertIncomplete = async () => {
    const response = await request();
    assert.equal(response.status,503);
    assert.equal(response.headers.get('content-disposition'),null);
    assert.equal((await response.json()).message,'Não foi possível exportar todas as despesas. Tente novamente.');
  };
  for(const count of [undefined, null, -1, 1.5, '0']) {
    stub({counts:[count,count]});
    await assertIncomplete();
  }
  for(const data of [null, {}, [], [null], [{...row,id:null}], [{...row,id:' '}], Array(201).fill(row)]) {
    stub({counts:[201,201],readPage:()=>data});
    await assertIncomplete();
  }
});

test('CSV still allows a confirmed empty export with the original header', async () => {
  stub({counts:[0,0]});
  const response = await request();
  assert.equal(response.status,200);
  assert.match(response.headers.get('content-disposition'),/^attachment;/);
  assert.equal(await response.text(),expenseCsvHeader.replace(/^\uFEFF/,''));
});
