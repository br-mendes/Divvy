import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';

const hook = registerHooks({resolve(specifier, context, next) {
  if (specifier === '@/lib/supabase/server') {
    return next('data:text/javascript,export const createSupabaseServerClient=async()=>globalThis.groupIsolationFixture;export const expenseClient=createSupabaseServerClient;', context);
  }
  if (specifier === '@/app/api/_utils/invitations') return next(new URL('../app/api/_utils/invitations.ts', import.meta.url).href, context);
  if (specifier === './expenses' && context.parentURL?.endsWith('/invitations.ts')) {
    return next('data:text/javascript,export const failure=(status,message)=>Response.json({message},{status});', context);
  }
  if (specifier === 'next/server') return next('next/server.js', context);
  return next(specifier, context);
}});
const { GET } = await import('../app/api/groups/[divvyId]/route.ts');
const { GET: preview } = await import('../app/api/invites/[token]/route.ts');
const { POST: accept } = await import('../app/api/invites/[token]/accept/route.ts');
hook.deregister();

const request = (divvyId) => GET(new Request('https://example.invalid/api/groups/'+divvyId), {params:Promise.resolve({divvyId})});
const groups = [{id:'g-a',creatorid:'owner-a'}, {id:'g-b',creatorid:'owner-b'}];
const roster = [
  {id:'m-1',divvy_id:'g-a',user_id:'owner-a',role:'owner'},
  {id:'m-2',divvy_id:'g-a',user_id:'member-a',role:'member'},
  {id:'m-3',divvy_id:'g-b',user_id:'owner-b',role:'owner'},
];

function fixture({ user = 'member-a', rosterError = false } = {}) {
  const reads = [];
  globalThis.groupIsolationFixture = {
    auth:{getUser:async()=>({data:{user:user?{id:user}:null}})},
    from(table) {
      const filters = {};
      const q = {
        select:()=>q,
        eq:(name,value)=>{filters[name]=value; return q;},
        in:async()=>({data:[]}),
        maybeSingle:async()=>{
          reads.push([table, {...filters}]);
          if (table==='divvies') return {data:groups.find(row=>row.id===filters.id)??null};
          if (table==='divvy_members') return {data:roster.find(row=>row.divvy_id===filters.divvy_id&&row.user_id===filters.user_id)??null};
          return {data:null};
        },
        then(resolve) {
          reads.push([table,{...filters}]);
          return resolve(table==='divvy_members' && !rosterError
            ? {data:roster.filter(row=>row.divvy_id===filters.divvy_id)}
            : {error:{message:'internal fixture error'}});
        },
      };
      return q;
    },
  };
  return reads;
}

test('group details return only the requested roster to a member, using the session identity', async () => {
  fixture();
  const res = await request('g-a');
  assert.equal(res.status,200);
  const body = await res.json();
  assert.equal(body.group.id,'g-a');
  assert.deepEqual(body.members.map(row=>row.userid),['owner-a','member-a']);
});

test('group details do not disclose group or roster when the session is not a member', async () => {
  const reads = fixture();
  const res = await request('g-b');
  assert.equal(res.status,403);
  assert.deepEqual(await res.json(),{ok:false,code:'FORBIDDEN',message:'Forbidden'});
  assert.deepEqual(reads,[['divvies',{id:'g-b'}],['divvy_members',{divvy_id:'g-b',user_id:'member-a'}]]);
});

test('group details distinguish unavailable roster from successful data', async () => {
  fixture({rosterError:true});
  const res = await request('g-a');
  assert.equal(res.status,500);
  assert.deepEqual(await res.json(),{ok:false,code:'DB_ERROR',message:'Não foi possível carregar os participantes.'});
});

test('unsigned group lookup does not read any records', async () => {
  const reads = fixture({user:null});
  const res = await request('g-a');
  assert.equal(res.status,401);
  assert.deepEqual(reads,[]);
});

test('invite entry routes use session-bound RPCs and the group returned by acceptance', async () => {
  const token = '00000000-0000-0000-0000-000000000110';
  const otherGroup = '00000000-0000-0000-0000-000000000020';
  const acceptedGroup = '00000000-0000-0000-0000-000000000010';
  const calls = [];
  globalThis.groupIsolationFixture = {
    auth:{getUser:async()=>({data:{user:{id:'invited-member'}}})},
    rpc:async(name, args)=>{
      calls.push([name,args]);
      return {data:name==='divvy_invite_name'?'Grupo A':acceptedGroup};
    },
  };
  const req = new Request('https://example.invalid/api/invites/'+token+'?divvyId='+otherGroup);
  const props = {params:Promise.resolve({token})};
  const info = await preview(req, props);
  assert.equal(info.headers.get('cache-control'),'no-store');
  assert.deepEqual(await info.json(),{ok:true,invite:{valid:true,divvy:{name:'Grupo A'}}});
  const response = await accept(new Request(req.url,{method:'POST'}), props);
  assert.equal(response.headers.get('cache-control'),'no-store');
  assert.deepEqual(await response.json(),{ok:true,divvyId:acceptedGroup});
  assert.deepEqual(calls,[['divvy_invite_name',{p_token:token}],['divvy_redeem',{p_token:token}]]);
});

test('invite entry routes stop unsigned callers and do not claim success for unavailable invites', async () => {
  const token = '00000000-0000-0000-0000-000000000110';
  const req = new Request('https://example.invalid/api/invites/'+token,{method:'POST'});
  const props = {params:Promise.resolve({token})};
  let calls = 0;
  const rpc = async()=>{calls++; return {error:{code:'42501',message:'internal fixture error'}}};
  globalThis.groupIsolationFixture = {auth:{getUser:async()=>({data:{user:null}})},rpc};
  assert.equal((await accept(req,props)).status,401);
  assert.equal(calls,0);
  globalThis.groupIsolationFixture = {auth:{getUser:async()=>({data:{user:{id:'invited-member'}}})},rpc};
  const denied = await accept(req,props);
  assert.equal(denied.status,403);
  assert.deepEqual(await denied.json(),{message:'Convite indisponível. Confira a validade e a conta conectada.'});
  assert.equal(calls,1);
});
