import assert from 'node:assert/strict';
import test from 'node:test';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';

const mock = source => 'data:text/javascript,'+encodeURIComponent(source);
const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (specifier==='next/server') return next(mock('export const NextResponse=Response'),context);
    if (specifier==='@/lib/supabase/server') return next(mock('export const expenseClient=async()=>globalThis.guardFixture'),context);
    if (specifier==='@/app/api/_utils/supabase') return next(mock('export const requireUser=async()=>({supabase:globalThis.guardFixture,user:{id:globalThis.guardActor}})'),context);
    if (specifier==='@/app/api/_utils/divvy') return next(mock('export const requireMemberOrCreator=async()=>({ok:true,isAdmin:true})'),context);
    if (specifier==='@/app/api/_utils/expenses') return next(mock('export const failure=(status,message)=>Response.json({ok:false,error:message,message},{status})'),context);
    if (specifier.startsWith('@/lib/')) return next(fileURLToPath(new URL('../'+specifier.slice(2)+'.ts',import.meta.url)),context);
    if (['./expenseCsv','./splits','./recurrence','./recurringListing'].includes(specifier)) return next(specifier+'.ts',context);
    return next(specifier,context);
  },
});
const { PATCH } = await import('../app/api/groups/[divvyId]/expenses/recurring/route.ts');
const { POST: reopen } = await import('../app/api/groups/[divvyId]/periods/[periodId]/reopen/route.ts');
hooks.deregister();
const actor='00000000-0000-0000-0000-000000000001';
const divvyId='00000000-0000-0000-0000-000000000010';
const id='26000000-0000-0000-0000-000000000003';
const params=Promise.resolve({divvyId,periodId:id});
const secret='erro interno confidencial';

test('pausa simultânea ao arquivamento devolve conflito em português, sem repetir escrita', async () => {
  const previous=process.env.DIVVY_RECURRING_ENABLED;
  process.env.DIVVY_RECURRING_ENABLED='1';
  const writes=[];
  const filters=[];
  globalThis.guardFixture={
    auth:{getUser:async()=>({data:{user:{id:actor}}})},
    from(table) {
      const q={
        select:()=>q,
        eq:(key,value)=>{filters.push([table,key,value]);return q;},
        update(change){writes.push({table,change});return q;},
        maybeSingle:async()=>table==='divvy_members'
          ? {data:{divvy_id:divvyId,user_id:actor},error:null}
          : {data:null,error:{code:'55P03',message:secret}},
      };
      return q;
    },
  };
  try {
    const response=await PATCH(new Request('https://test.invalid',{method:'PATCH',body:JSON.stringify({id,active:false})}),{params});
    assert.equal(response.status,409);
    const result=await response.json();
    assert.match(result.error,/alterado simultaneamente/);
    assert(!JSON.stringify(result).includes(secret));
    assert.deepEqual(writes,[{table:'divvy_expense_schedules',change:{active:false}}]);
    assert.deepEqual(filters,[
      ['divvy_members','divvy_id',divvyId],['divvy_members','user_id',actor],
      ['divvy_expense_schedules','id',id],['divvy_expense_schedules','group_id',divvyId],
      ['divvy_expense_schedules','owner_id',actor],
    ]);
  } finally {
    delete globalThis.guardFixture;
    if(previous===undefined) delete process.env.DIVVY_RECURRING_ENABLED;
    else process.env.DIVVY_RECURRING_ENABLED=previous;
  }
});
test('reabertura negada por grupo arquivado mantém conflito e não confirma alteração',async()=>{
  const calls=[];
  globalThis.guardActor=actor;
  globalThis.guardFixture={rpc:async(...args)=>{calls.push(args);return {data:null,error:{code:'P0001',message:secret}}}};
  try {
    const response=await reopen(new Request('https://test.invalid',{method:'POST'}),{params});
    assert.equal(response.status,409);
    const result=await response.json();
    assert.equal(result.ok,false);
    assert.match(result.error,/histórico/);
    assert(!JSON.stringify(result).includes(secret));
    assert.deepEqual(calls,[['divvy_change_period',{p_group:divvyId,p_action:'reopen',p_period:id}]]);
  } finally {delete globalThis.guardFixture;delete globalThis.guardActor;}
});
