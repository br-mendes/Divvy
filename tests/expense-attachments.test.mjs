import { registerHooks } from 'node:module';
import assert from 'node:assert/strict';
import test from 'node:test';
const hook=registerHooks({resolve(s,c,next){
  if(s==='@/lib/supabase/server') return next('data:text/javascript,export const createSupabaseServerClient=async()=>globalThis.attachmentFixture',c);
  if(s==='@/lib/supabase/env') return next('data:text/javascript,export const hasSupabaseEnv=()=>true',c);
  if(s.startsWith('@/app/api/_utils/')||s.startsWith('@/lib/')) return next(new URL('../'+s.slice(2)+'.ts',import.meta.url).href,c);
  if(s==='./splits' && c.parentURL?.endsWith('/lib/recurrence.ts')) return next(new URL('../lib/splits.ts',import.meta.url).href,c);
  if(s.endsWith('/catalog'))return next(s+'.ts',c);
  if(s==='next/server')return next('next/server.js',c);
  return next(s,c);
}});
const root='../app/api/groups/[divvyId]/expenses/[expenseId]/attachments/';
const {GET:list,POST:upload}=await import(root+'route.ts');
const {GET:download}=await import(root+'[attachmentId]/download/route.ts');
const {DELETE:remove}=await import(root+'[attachmentId]/route.ts');
hook.deregister();
const group='25000000-0000-0000-0000-000000000010',expense='25000000-0000-0000-0000-000000000020',actor='25000000-0000-0000-0000-000000000030',id='25000000-0000-0000-0000-000000000040';
const scope={divvyId:group,expenseId:expense},context={params:Promise.resolve({...scope,attachmentId:id})};
const request=new Request('https://example.test/comprovante');
const path=group+'/'+expense+'/recibo.pdf';
const home='https://storage.example.test';
const current={id,divvy_id:group,expense_id:expense,storage_bucket:'expense-attachments',storage_path:path,file_name:'recibo.pdf'};
const legacy={id,divvyid:group,expenseid:expense,bucket:'receipts',path:'divvy/'+path,filename:'recibo.pdf'};
const signed=(b='expense-attachments',p=path)=>home+'/storage/v1/object/sign/'+b+'/'+p+'?token=fixture';
const marker='diagnóstico técnico fictício';
function setup(options={}){
  process.env.NEXT_PUBLIC_SUPABASE_URL=home;
  const calls=[],writes=[],storage=[],plans=[];
  let memberReads=0;
  const mock={auth:{getUser:async()=>options.authResult??{data:{user:options.session===false?null:{id:actor}},error:null}},
    from(table){
      calls.push(table);
      let compact=false,filters=[],action='read';
      const q={
        select(cols,opts){compact=cols.startsWith('id,divvyid,expenseid,bucket');if(opts) plans.push(opts);return q;},
        eq(col,value){filters.push([col,value]);return q;},
        order(){return q;},lte(){return q;},gte(){return q;},
        limit(){if(table==='divvy_periods')return Promise.resolve({data:[],error:null});return q;},
        insert(payload){action='insert';writes.push([table,payload]);return q;},
        delete(){action='delete';writes.push([table,'delete']);return q;},
        single:async()=>options.insertResult??{data:current,error:null},
        maybeSingle:async()=>{
          if(table==='divvy_members'){
            memberReads++;
            return (memberReads>1&&options.lost)?{data:null,error:null}:options.membership??{data:{divvy_id:group,user_id:actor,role:'owner'},error:null};
          }
          if(table==='expenses')return {data:{id:expense,divvyid:group,date:'2026-12-15',locked:false},error:null};
          if(table==='divvies')return {data:{id:group,creatorid:actor,isarchived:options.archived===true},error:null};
          if(action==='delete')return options.deleteResult??{data:{id},error:null};
          plans.push(filters);
          if(options.compact&&!compact)return {data:null,error:{code:'42703'}};
          return options.receipt??{data:options.compact?legacy:current,error:null};
        },
        then(resolve){
          plans.push(filters);
          if(options.compact&&!compact)return resolve({data:null,error:{code:'PGRST204'}});
          const data=options.rows??[options.compact?legacy:current];
          return resolve(options.listResult??{data,count:options.count??data.length,error:null});
        },
      };
      return q;
    },
    storage:{from:bucket=>({
      exists:async p=>{storage.push(['exists',bucket,p]);return options.exists??{data:true,error:null};},
      createSignedUrl:async p=>{storage.push(['sign',bucket,p]);return options.signedResult??{data:{signedUrl:signed(bucket,p)},error:null};},
      remove:async paths=>{storage.push(['remove',bucket,paths]);return options.removeResult??{data:[{name:path}],error:null};},
    })},
  };
  globalThis.attachmentFixture=mock;
  return {calls,writes,storage,plans};
}
async function check(response,status){
  assert.equal(response.status,status);
  assert.match(response.headers.get('cache-control')??'',/private, no-store/);
  const body=await response.json();
  assert.equal(body.ok,status===200||status===201);
  assert(!JSON.stringify(body).includes(marker));
  return body;
}
const post=()=>upload(new Request(request.url,{method:'POST',body:JSON.stringify({bucket:'expense-attachments',path,filename:'recibo.pdf',mimetype:'application/pdf',sizebytes:10})}),context);
test('lista sem sessão ou vínculo não divulga vazio aparente; erro operacional é 503',async()=>{
  let f=setup({session:false});await check(await list(request,context),401);assert.deepEqual(f.calls,[]);
  f=setup({authResult:{data:null,error:{status:503,message:marker}}});await check(await list(request,context),503);assert.deepEqual(f.calls,[]);
  f=setup({membership:{data:null}});await check(await list(request,context),403);assert.deepEqual(f.calls,['divvy_members']);
  f=setup({listResult:{data:null,error:{message:marker}}});await check(await list(request,context),503);
  f=setup({rows:[]});assert.deepEqual(await check(await list(request,context),200),{ok:true,...scope,attachments:[]});
  f=setup({lost:true});await check(await list(request,context),403);
});
test('lista exige count exato e todas as linhas do escopo antes de autorizar reconciliação',async()=>{
  setup({count:2});await check(await list(request,context),503);
  setup({rows:[current,{...current,expense_id:'other'}]});await check(await list(request,context),503);
  setup({rows:[current,current]});await check(await list(request,context),503);
  setup({rows:[{...current,storage_path:'other/expense/file.pdf'}]});await check(await list(request,context),503);
  setup();const out=await check(await list(request,context),200);
  assert.equal(out.attachments[0].id,id);
});
test('assinatura deve apontar ao objeto exato e novamente confirmar acesso',async()=>{
  let f=setup();const out=await check(await download(request,context),200);
  assert.deepEqual(out,{ok:true,url:signed(),expiresIn:300});
  assert.deepEqual(f.storage,[['sign','expense-attachments',path]]);
  for(const result of [{error:{message:marker}},{data:{signedUrl:signed('receipts','divvy/'+path)}},{data:{signedUrl:signed('expense-attachments',path+'wrong')}}]){
    setup({signedResult:result});await check(await download(request,context),503);
  }
  f=setup({signedResult:{error:{statusCode:'403'}}});await check(await download(request,context),403);
  f=setup({lost:true});await check(await download(request,context),403);
  f=setup({receipt:{data:{...current,id:'other'},error:null}});await check(await download(request,context),409);assert.deepEqual(f.storage,[]);
});
test('compatibilidade compacta mantém arquivo histórico só em leitura',async()=>{
  const f=setup({compact:true});
  const out=await check(await list(request,context),200);assert.deepEqual(out.attachments.map(row=>row.id),[id]);
  assert.deepEqual(f.plans.find(p=>Array.isArray(p)&&p[0]?.[0]==='divvyid'),[['divvyid',group],['expenseid',expense]]);
  await check(await download(request,context),200);
  await check(await remove(request,context),409);
  assert.deepEqual(f.storage,[['sign','receipts',legacy.path]]);
  assert.deepEqual(f.writes,[]);
});
test('POST vínculo aceita somente objeto confirmado e retorno exato; nunca tenta uma segunda escrita',async()=>{
  let f=setup({exists:{data:false,error:null}});await check(await post(),409);assert.deepEqual(f.writes,[]);
  f=setup({exists:{data:null,error:{status:401}}});await check(await post(),401);assert.deepEqual(f.writes,[]);
  f=setup({lost:true});await check(await post(),403);assert.deepEqual(f.writes,[]);
  for(const mismatched of [{...current,storage_path:path+'wrong'},{...current,storage_bucket:'receipts'},{...current,expense_id:'wrong'},{...current,id:'invalid'},null]){
    f=setup({insertResult:{data:mismatched,error:null}});await check(await post(),503);
    assert.equal(f.writes.length,1);
  }
  f=setup({insertResult:{error:{code:'42501',message:marker}}});await check(await post(),403);assert.equal(f.writes.length,1);
  f=setup();const out=await check(await post(),201);
  assert.equal(out.attachment.path,path);
  assert.equal(f.writes.length,1);
});
test('DELETE protege arquivo histórico, exige recibo Storage exato e não apaga metadata sem confirmação',async()=>{
  let f=setup({archived:true});await check(await remove(request,context),409);assert.deepEqual(f.storage,[]);
  f=setup({removeResult:{data:[{name:'wrong'}],error:null}});await check(await remove(request,context),503);assert.deepEqual(f.writes,[]);
  f=setup({removeResult:{data:null,error:{status:403}}});await check(await remove(request,context),403);assert.deepEqual(f.writes,[]);
  f=setup({deleteResult:{data:{id:'wrong'},error:null}});await check(await remove(request,context),503);assert.equal(f.writes.length,1);
  f=setup();assert.deepEqual(await check(await remove(request,context),200),{ok:true,...scope,attachmentId:id});
  assert.deepEqual(f.storage,[['remove','expense-attachments',[path]]]);
  assert.deepEqual(f.writes,[['expense_attachments','delete']]);
});
