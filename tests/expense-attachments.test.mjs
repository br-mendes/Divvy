import { registerHooks } from 'node:module';
import assert from 'node:assert/strict';
import test from 'node:test';
const hook=registerHooks({resolve(s,c,next){
  if(s==='@/lib/supabase/server') return next('data:text/javascript,export const createSupabaseServerClient=async()=>globalThis.attachmentFixture',c);
  if(s==='@/app/api/_utils/attachmentWriteAccess') return next(new URL('../app/api/_utils/attachmentWriteAccess.ts',import.meta.url).href,c);
  if(s==='@/lib/recurrence') return next(new URL('../lib/recurrence.ts',import.meta.url).href,c);
  if(s==='./splits' && c.parentURL?.endsWith('/lib/recurrence.ts')) return next(new URL('../lib/splits.ts',import.meta.url).href,c);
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
        maybeSingle:async()=>({data:{storage_bucket:'expense-attachments',storage_path:'comprovante-ficticio'},error:null}),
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
