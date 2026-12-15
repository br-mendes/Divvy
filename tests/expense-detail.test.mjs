import { registerHooks } from 'node:module';
import assert from 'node:assert/strict';
import test from 'node:test';

const hook = registerHooks({resolve(specifier, context, next) {
  if (specifier === '@/app/api/_utils/expenses') return next('data:text/javascript,export const failure=()=>{};export const writeExpense=()=>{};',context);
  if (specifier === '@/lib/supabase/server') return next('data:text/javascript,export const createSupabaseServerClient=async()=>globalThis.expenseDetailMock;',context);
  if (specifier === 'next/server') return next('next/server.js',context);
  return next(specifier,context);
}});
const { GET } = await import('../app/api/groups/[divvyId]/expenses/[expenseId]/route.ts');
hook.deregister();

const path = {divvyId:'grupo-sintetico-a',expenseId:'despesa-sintetica'};
const request = () => GET(new Request('https://example.test/despesa'),{params:Promise.resolve(path)});
function setup({ signedIn = true, data = null, error = null } = {}) {
  const state = {reads:0};
  globalThis.expenseDetailMock = {
    auth:{getUser:async()=>({data:{user:signedIn?{id:'dono-sintetico'}:null},error:null})},
    from(table) {
      state.reads++;
      assert.equal(table,'expenses');
      const q = {
        select:()=>q,
        eq:(field,value)=>{ assert.deepEqual([field,value],['id',path.expenseId]); return q; },
        maybeSingle:async()=>({data,error}),
      };
      return q;
    },
  };
  return state;
}
test('a leitura sem sessão não consulta a despesa', async () => {
  const state=setup({signedIn:false});
  const result=await request();
  assert.equal(result.status,401);
  assert.equal((await result.json()).message,'Entre novamente.');
  assert.equal(state.reads,0);
});
test('falha de leitura retorna mensagem em português sem detalhes internos do banco', async () => {
  const state=setup({error:{message:'diagnóstico técnico simulado'}});
  const result=await request();
  assert.equal(result.status,500);
  assert.deepEqual(await result.json(),{ok:false,code:'DB_ERROR',message:'Não foi possível carregar a despesa.',where:'expense_get'});
  assert.equal(state.reads,4);
});
test('detalhe de despesa preserva a resposta para o grupo correto e não a mostra para outro', async () => {
  setup({data:{id:path.expenseId,divvyid:'grupo-sintetico-b'}});
  const outside=await request();
  assert.equal(outside.status,404);
  assert.deepEqual(await outside.json(),{ok:false,code:'NOT_FOUND',message:'Despesa não encontrada.'});
  const own={id:path.expenseId,divvyid:path.divvyId,amount:2};
  setup({data:own});
  const inside=await request();
  assert.equal(inside.status,200);
  assert.deepEqual((await inside.json()).expense,own);
});
