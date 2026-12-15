import { registerHooks } from 'node:module';
import assert from 'node:assert/strict';
import test from 'node:test';
const hook=registerHooks({resolve(s,c,next){
  if(s==='@/lib/supabase/server') return next('data:text/javascript,export const createSupabaseServerClient=async()=>globalThis.attachmentFixture',c);
  if(s==='@/app/api/_utils/attachmentWriteAccess') return next(new URL('../app/api/_utils/attachmentWriteAccess.ts',import.meta.url).href,c);
  if(s==='@/lib/recurrence') return next(new URL('../lib/recurrence.ts',import.meta.url).href,c);
  if(s==='./splits' && c.parentURL?.endsWith('/lib/recurrence.ts')) return next(new URL('../lib/splits.ts',import.meta.url).href,c);
  if(s.endsWith('/catalog'))return next(s+'.ts',c);
  if(s==='next/server')return next('next/server.js',c);
  return next(s,c);
}});
const root='../app/api/groups/[divvyId]/expenses/[expenseId]/attachments/';
const {GET:list}=await import(root+'route.ts');
const {GET:download}=await import(root+'[attachmentId]/download/route.ts');
hook.deregister();
const context={params:Promise.resolve({divvyId:'grupo-ficticio',expenseId:'despesa-ficticia',attachmentId:'comprovante-ficticio'})};
const request=new Request('https://example.test/comprovante');
function setup({session=true, failing=false, signedUrl=null}={}){
  const calls=[];
  const marker='diagnóstico técnico fictício';
  const mock={auth:{getUser:async()=>({data:{user:session?{id:'pessoa-ficticia'}:null},error:null})},
    from(table){
      calls.push(table);
      const q={select:()=>q,eq:()=>q,
        order:async()=>({data:[],error:failing?{message:marker}:null}),
        maybeSingle:async()=>({data:{storage_bucket:'expense-attachments',storage_path:'grupo-ficticio/despesa-ficticia/recibo.pdf'},error:null}),
      };
      return q;
    },
    storage:{from:()=>({createSignedUrl:async()=>({data:signedUrl?{signedUrl}:null,error:signedUrl?null:{message:marker}})})},
  };
  globalThis.attachmentFixture=mock;
  return calls;
}
test('comprovantes sem sessão não são consultados; erro e lista vazia são distintos',async()=>{
  const calls=setup({session:false});
  assert.equal((await list(request,context)).status,401);
  assert.equal(calls.length,0);
  setup();
  assert.deepEqual(await (await list(request,context)).json(),{ok:true,attachments:[]});
  setup({failing:true});
  const out=await list(request,context);
  assert.equal(out.status,500);
  assert.equal((await out.json()).message,'Não foi possível listar os comprovantes.');
});
test('resposta do link do comprovante é privada e não deve ser armazenada em cache',async()=>{
  setup();
  const failure=await download(request,context);
  assert.equal(failure.status,500);
  assert.match(failure.headers.get('cache-control'),/private, no-store/);
  assert.equal((await failure.json()).message,'Não foi possível gerar o link do comprovante.');
  const url='https://example.test/download-ficticio';
  setup({signedUrl:url});
  const ok=await download(request,context);
  assert.equal(ok.status,200);
  assert.match(ok.headers.get('cache-control'),/private, no-store/);
  assert.deepEqual(await ok.json(),{ok:true,url,expiresIn:300});
});

test('detecta esquema compacto por erro de coluna e mantém recibo legado em leitura com escopo exato',async()=>{
  let plans=[], signed=[];
  const group='grupo-ficticio',expense='despesa-ficticia';
  const row={id:'recibo',bucket:'receipts',path:'divvy/'+group+'/'+expense+'/recibo.pdf',filename:'recibo.pdf'};
  globalThis.attachmentFixture={
    auth:{getUser:async()=>({data:{user:{id:'pessoa-ficticia'}}})},
    from(){let compact=false;let filters=[];const q={
      select(cols){compact=cols.includes(',bucket,');return q;},
      eq(col,value){filters.push([col,value]);return q;},
      order:async()=>{plans.push(filters);return compact?{data:[row,{...row,path:'divvy/outro/grupo/recibo.pdf'}],error:null}:{data:null,error:{code:'42703'}};},
      maybeSingle:async()=>{plans.push(filters);return compact?{data:row,error:null}:{data:null,error:{code:'PGRST204'}};},
    };return q;},
    storage:{from:bucket=>({createSignedUrl:async path=>{signed.push([bucket,path]);return {data:{signedUrl:'https://example.test/file'}};}})},
  };
  const out=await (await list(request,context)).json();
  assert.deepEqual(out.attachments.map(x=>x.id),['recibo']);
  assert.deepEqual(plans[1],[['divvyid',group],['expenseid',expense]]);
  assert.equal((await download(request,context)).status,200);
  assert.deepEqual(signed,[['receipts',row.path]]);
  row.path='divvy/outro/grupo/recibo.pdf';
  assert.equal((await download(request,context)).status,409);
  assert.equal(signed.length,1);
});

test('recusa remoção aparente sem o objeto exato antes de apagar metadata',async()=>{
  const {confirmedStorageRemoval}=await import(root+'catalog.ts');
  const path='group/expense/object.pdf';
  assert.equal(confirmedStorageRemoval([],path),false);
  assert.equal(confirmedStorageRemoval([{name:'other/expense/object.pdf'}],path),false);
  assert.equal(confirmedStorageRemoval([{name:path}],path),true);
});
