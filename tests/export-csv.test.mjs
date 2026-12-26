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
    const aliases = {'@/lib/recurrence':'../lib/recurrence.ts','@/lib/expenseCsv':'../lib/expenseCsv.ts'};
    if (aliases[specifier]) return next(fileURLToPath(new URL(aliases[specifier], import.meta.url)), ctx);
    if (specifier.startsWith('./') && !specifier.endsWith('.ts')) return next(specifier + '.ts',ctx);
    return next(specifier, ctx);
  },
});
const { GET } = await import('../app/api/groups/[divvyId]/expenses/export.csv/route.ts');
hooks.deregister();

const group = '12345678-1234-1234-1234-123456789abc';
const user = '00000000-0000-0000-0000-000000000001';
const id = n => '25000000-0000-0000-0000-' + String(n).padStart(12,'0');
const row = {id:id(1),divvyid:group,date:'2026-12-14',description:'Café; "mesa"\nlivre',category:'Viagem',amount:'12.05',currency:'BRL',locked:true};
const request = (query='', id=group) => GET(new Request('https://example.test/export.csv'+query), {params:Promise.resolve({divvyId:id})});

function stub({signedIn=true, rows=[], error=null, mutate=data=>data, reject=false}={}) {
  const calls=[];
  globalThis.divvyCsvFixture={
    auth:{getUser:async()=>({data:{user:signedIn?{id:user}:null}})},
    from(){assert.fail('No separate membership/count/paged expense read is permitted');},
    rpc:async(name,args)=>{
      calls.push({name,args});
      assert.equal(name,'divvy_expense_csv_snapshot');
      assert.equal(args.p_group,group);
      if(reject) throw Error('connection failure');
      return {error,data:mutate({divvyId:group,userId:user,from:args.p_from,to:args.p_to,count:rows.length,rows})};
    }
  };
  return calls;
}
async function assertFailure(response,status) {
  assert.equal(response.status,status);
  assert.match(response.headers.get('cache-control'),/private, no-store/);
  assert.equal(response.headers.get('content-disposition'),null);
  assert.equal((await response.json()).ok,false);
}

test('CSV opens in pt-BR, preserves text and safely escapes formula/control prefixes',()=>{
  assert.equal(expenseCsvHeader.charCodeAt(0),0xfeff);
  assert.equal(expenseCsvLine(row),'"2026-12-14";"Café; ""mesa""\nlivre";"Viagem";12,05;"BRL";"Sim";"'+row.id+'"\r\n');
  for(const value of ['=texto',' +texto','\ttexto','\rtexto','\u200f@texto','＝texto','-texto']){
    assert.ok(expenseCsvLine({...row, description:value}).includes(';"\''+value+'";'));
  }
  assert.match(expenseCsvLine({...row,amount:'-10.1'}),/;-10,10;/);
  assert.match(expenseCsvLine({...row,amount:'9007199254740993.01'}),/;9007199254740993,01;/);
  assert.match(expenseCsvLine({...row,amount:null,currency:null,locked:null}),/;;"";"Não informado";/);
  assert.throws(()=>expenseCsvLine({...row,amount:'2;outro'}));
});

test('inclusive limits, open intervals and invalid calendar dates',()=>{
  const period=(q)=>exportPeriod(new URLSearchParams(q));
  assert.deepEqual(period(''),{from:null,to:null});
  assert.deepEqual(period('from=2024-02-29&to=2024-02-29'),{from:'2024-02-29',to:'2024-02-29'});
  assert.deepEqual(period('to=2026-01-01'),{from:null,to:'2026-01-01'});
  for(const q of ['from=2026-02-29','from=2026-12-02&to=2026-12-01','from=2026-1-1','from=2026-01-01&from=2026-02-01','from=0000-01-01']) assert.equal(period(q),null);
});

test('anonymous and forbidden requests cannot return CSV',async()=>{
  const anonymous=stub({signedIn:false});
  await assertFailure(await request(),401);
  assert.deepEqual(anonymous,[]);
  const outsider=stub({error:{code:'P1491'}});
  await assertFailure(await request(),403);
  assert.deepEqual(outsider,[{name:'divvy_expense_csv_snapshot',args:{p_group:group,p_from:null,p_to:null}}]);
});

test('single RPC emits exact filtered 201-row CSV bytes, with UTF-8 BOM, no paging',async()=>{
  const rows=Array.from({length:201},(_,i)=>({...row,id:id(i),description:'Linha '+i}));
  const calls=stub({rows});
  const result=await request('?from=2026-12-14&to=2026-12-14',group.toUpperCase());
  assert.equal(result.status,200);
  assert.match(result.headers.get('content-disposition'),/^attachment;/);
  assert.equal(result.headers.get('content-type'),'text/csv; charset=utf-8');
  assert.deepEqual(Buffer.from(await result.arrayBuffer()),Buffer.from(expenseCsvHeader+rows.map(expenseCsvLine).join('')));
  assert.deepEqual(calls,[{name:'divvy_expense_csv_snapshot',args:{p_group:group,p_from:'2026-12-14',p_to:'2026-12-14'}}]);
});

test('check envelope, identity, bounds, rows and complete count, never issue a fallback or partial attachment',async()=>{
  for(const mutate of [
    ()=>null,()=>[], data=>({...data,divvyId:id(9)}),data=>({...data,userId:id(9)}),
    data=>({...data,from:'2026-01-01'}),data=>({...data,to:'2026-01-01'}),
    ...[undefined,null,-1,1.5,'1',2].map(count=>data=>({...data,count})),
    ...[null,{},[],[null],[{...row,id:null}],[{...row,id:' '}],[{...row,id:row.id.toUpperCase()+'x'}],
      [{...row,divvyid:id(9)}],[{...row,description:33}],[{...row,category:false}],
      [{...row,currency:1}],[{...row,locked:'false'}],[{...row,amount:3}],[{...row,amount:'bad'}],
      [{...row,date:'2026-02-30'}],[{...row,date:'2026-12-14Txx'}],[{...row,date:undefined}]]
      .map(rows=>data=>({...data,rows})),
    data=>({...data,count:2,rows:[row,row]})
  ]) {
    const calls=stub({rows:[row],mutate});
    await assertFailure(await request(),503);
    assert.equal(calls.length,1);
  }
  stub({rows:[row]});
  await assertFailure(await request('?from=2026-12-15'),503);
  stub({rows:[{...row,date:null}]});
  await assertFailure(await request('?to=2026-12-14'),503);
});

test('reject unsupported schema, missing RPC, invalid input and connection failure',async()=>{
  for(const code of ['P1492','PGRST202','42501']) {
    const calls=stub({error:{code}});
    await assertFailure(await request(),503);
    assert.equal(calls.length,1);
  }
  stub({reject:true});
  await assertFailure(await request(),503);
  const invalid=stub();
  await assertFailure(await request('?from=2026-02-30'),400);
  await assertFailure(await request('','invalid'),400);
  assert.equal(invalid.length,0);
});

test('5000 rows exactly accepted, 5001 and server cap denied',async()=>{
  const rows=Array.from({length:5000},(_,i)=>({...row,id:id(i)}));
  stub({rows});
  assert.equal((await request()).status,200);
  stub({mutate:d=>({...d,count:5001})});
  await assertFailure(await request(),413);
  stub({error:{code:'P1490'}});
  await assertFailure(await request(),413);
});

test('final CSV limit includes BOM, CRLF and escaped bytes; exact 4MiB is valid',async()=>{
  const byteLimit=4*1024*1024;
  const blank={...row,description:''};
  const remaining=byteLimit-Buffer.byteLength(expenseCsvHeader+expenseCsvLine(blank));
  const exact={...blank,description:'a'.repeat(remaining)};
  stub({rows:[exact]});
  const accepted=await request();
  assert.equal(accepted.status,200);
  assert.equal((await accepted.arrayBuffer()).byteLength,byteLimit);
  stub({rows:[{...exact,description:exact.description+'a'}]});
  await assertFailure(await request(),413);
  stub({rows:[{...exact,description:'"'+exact.description.slice(1)}]});
  await assertFailure(await request(),413);
});

test('legacy civil timestamp includes the entire final day; bounded timezone is unsupported',async()=>{
  for (const date of ['2026-12-14T00:00:00','2026-12-14T12:00:00','2026-12-14T23:59:59.999999','2026-12-14']) {
    stub({rows:[{...row,date}]});
    assert.equal((await request('?from=2026-12-14&to=2026-12-14')).status,200);
  }
  for(const date of ['2026-12-13T23:59:59.999999','2026-12-15T00:00:00','2026-12-14T00:00:00-03:00']) {
    stub({rows:[{...row,date}]});
    await assertFailure(await request('?from=2026-12-14&to=2026-12-14'),503);
  }
  stub({rows:[{...row,date:'2026-12-14T00:00:00-03:00'}]});
  assert.equal((await request()).status,200);
});

test('filename captures exact query dates and verified empty output has original BOM and header',async()=>{
  const name='divvy-despesas-'+group;
  assert.equal(expenseCsvFilename(group.toUpperCase(),{from:null,to:null}),name+'.csv');
  assert.equal(expenseCsvFilename(group,{from:'2026-01-01',to:null}),name+'-2026-01-01_a_fim.csv');
  assert.equal(expenseCsvFilename(group,{from:null,to:'2026-02-01'}),name+'-inicio_a_2026-02-01.csv');
  stub();
  const result=await request('?from=2026-12-14&to=2026-12-15');
  assert.equal(result.status,200);
  assert.equal(result.headers.get('content-disposition'),'attachment; filename="'+name+'-2026-12-14_a_2026-12-15.csv"');
  assert.deepEqual(Buffer.from(await result.arrayBuffer()),Buffer.from(expenseCsvHeader));
});
