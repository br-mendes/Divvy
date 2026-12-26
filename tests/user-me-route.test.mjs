import assert from 'node:assert/strict';
import test from 'node:test';
import {registerHooks} from 'node:module';
const hook=registerHooks({resolve(s,c,next){
  if(s==='@/lib/supabase/server')return next('data:text/javascript,export const createSupabaseServerClient=async()=>globalThis.meFixture',c);
  if(s==='next/server')return next('next/server.js',c);
  return next(s,c);
}});
const {GET}=await import('../app/api/user/me/route.ts');
hook.deregister();
const id='11111111-1111-1111-1111-111111111111',other='22222222-2222-2222-2222-222222222222';
const user={id,email:'fixture@example.test'};
function fixture({auth={data:{user},error:null},profile={data:{id,fullname:'Nome'},error:null}}={}){
 const calls=[];
 globalThis.meFixture={auth:{getUser:async()=>{if(auth instanceof Error)throw auth;return auth;}},from(table){
  calls.push(['from',table]);const q={};
  q.select=(...args)=>{calls.push(['select',...args]);return q;};
  q.eq=(...args)=>{calls.push(['eq',...args]);return q;};
  q.maybeSingle=async()=>{if(profile instanceof Error)throw profile;return profile;};
  return q;
 }};
 return calls;
}
async function verify(status,options){
 const calls=fixture(options),response=await GET();
 assert.equal(response.status,status);assert.match(response.headers.get('cache-control'),/private, no-store/);
 const body=await response.json();assert.equal(body.ok,status===200);
 if(status!==200){assert.doesNotMatch(JSON.stringify(body),/privado|fixture@example/);assert.equal('profile' in body,false);}
 return {calls,body};
}
test('sem sessão: 401 em português, sem leitura do perfil nem cache',async()=>{
 for(const auth of [{data:{user:null},error:null},{data:null,error:{name:'AuthSessionMissingError',message:'privado'}},
  {data:null,error:{status:401,message:'privado'}},{data:null,error:{status:403,message:'privado'}}]){
  const {calls,body}=await verify(401,{auth});assert.equal(calls.length,0);assert.equal(body.message,'Entre novamente.');
 }
});
test('falha do provedor ou identidade inválida: 503 sem sucesso fictício nem detalhes crus',async()=>{
 for(const auth of [{data:null,error:{status:503,message:'privado'}},new Error('privado'),{data:{user:{id:'bad'}},error:null}]){
  const {calls}=await verify(503,{auth});assert.equal(calls.length,0);
 }
 for(const profile of [{data:null,error:{code:'42P01',message:'privado'}},new Error('privado'),{data:undefined,error:null},
  {data:[{id}],error:null},{data:{id:other,fullname:'privado'},error:null},{data:{fullname:'privado'},error:null}]){
  const {calls}=await verify(503,{profile});assert.deepEqual(calls,[['from','userprofiles'],['select','*'],['eq','id',id]]);
 }
});
test('perfil próprio ou ausência canônica confirmada mantém contrato válido',async()=>{
 for(const data of [{id,fullname:'Nome'},null]){
  const {calls,body}=await verify(200,{profile:{data,error:null}});
  assert.deepEqual(calls,[['from','userprofiles'],['select','*'],['eq','id',id]]);
  assert.deepEqual(body,{ok:true,user,profile:data,profileTable:'userprofiles',profileError:null,authMode:'cookie'});
 }
});
