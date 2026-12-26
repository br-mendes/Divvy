// Anonymous transport contract of the exact local build, not authenticated UAT.
import assert from 'node:assert/strict';
import {spawn,execFileSync} from 'node:child_process';
import {createServer} from 'node:http';
import fs from 'node:fs';
import {setTimeout as delay} from 'node:timers/promises';
import ts from 'typescript';

const output=process.argv[2];
assert(output,'Provide a private JSON receipt path');
const tree=execFileSync('git',['write-tree'],{encoding:'utf8'}).trim();
const routeFiles=execFileSync('git',['ls-files','-z','app/api'],{encoding:'utf8'}).split('\0').filter(x=>x.endsWith('/route.ts'));
const methods=new Set(['GET','POST','PUT','PATCH','DELETE','HEAD','OPTIONS']);
const declared=(file)=>{
  const src=ts.createSourceFile(file,fs.readFileSync(file,'utf8'),ts.ScriptTarget.Latest,true);
  const names=[];
  for(const n of src.statements){
    if(ts.isExportDeclaration(n)&&n.exportClause&&ts.isNamedExports(n.exportClause)){
      for(const x of n.exportClause.elements)if(methods.has(x.name.text))names.push(x.name.text);
    }else if(n.modifiers?.some(m=>m.kind===ts.SyntaxKind.ExportKeyword)){
      if(ts.isFunctionDeclaration(n)&&n.name&&methods.has(n.name.text))names.push(n.name.text);
      if(ts.isVariableStatement(n))for(const d of n.declarationList.declarations)if(ts.isIdentifier(d.name)&&methods.has(d.name.text))names.push(d.name.text);
    }
  }
  assert(names.length>0,file+' no explicit method');
  assert.equal(new Set(names).size,names.length);
  return names;
};
const fixtures={divvyId:'00000000-0000-0000-0000-000000000010',id:'00000000-0000-0000-0000-000000000011',userId:'00000000-0000-0000-0000-000000000012',expenseId:'00000000-0000-0000-0000-000000000013',categoryId:'00000000-0000-0000-0000-000000000014',attachmentId:'00000000-0000-0000-0000-000000000015',inviteId:'00000000-0000-0000-0000-000000000016',paymentId:'00000000-0000-0000-0000-000000000017',periodId:'00000000-0000-0000-0000-000000000018',requestId:'00000000-0000-0000-0000-000000000019',token:'00000000-0000-0000-0000-000000000020'};
const toPath=f=>f.replace(/^app/,'').replace(/\/route\.ts$/,'').replace(/\[([^\]]+)\]/g,(_,parameter)=>{assert(fixtures[parameter],parameter);return fixtures[parameter]});
const stubRoutes=new Set([
 'account/delete','account/leave-all','admin/groups','admin/requests','admin/tickets/[id]','admin/users/[id]/status','admin/users','balance','dashboard/data','expenses/[id]','expenses/[id]/unlock','groups/[divvyId]/invites/[inviteId]/resend','groups/[divvyId]/invites/[inviteId]/revoke','groups/[divvyId]/invites/list','groups/[divvyId]/invites','groups/[divvyId]/me/permissions','groups/[divvyId]/members/[userId]/remove','support',
]);
const expected=(f,m,on)=>{
 const r=f.replace(/^app\/api\//,'').replace(/\/route\.ts$/,'');
 if(stubRoutes.has(r))return 501;
 if((r==='groups/[divvyId]/payments'&&m==='POST')||(r==='groups/[divvyId]/payments/[paymentId]'&&m==='DELETE'))return 501;
 if(r==='auth/session')return m==='GET'?200:403;
 if(r==='invite/accept')return 400;
 if(r==='groups/[divvyId]/fixed')return on?400:404;
 if(r==='groups/[divvyId]/expenses/recurring'||r==='groups/[divvyId]/settlements/payments')return on?401:404;
 return 401;
};
const port=38531,base='http://127.0.0.1:'+port;
const providerHits=[];
const trap=createServer((req,res)=>{providerHits.push({method:req.method,path:req.url});res.writeHead(503);res.end();});
await new Promise((resolve,reject)=>{trap.once('error',reject);trap.listen(54321,'127.0.0.1',resolve)});
const receipts=[];
const check=async(label,path,method,expectedStatus,extra={})=>{
 try{
 const response=await fetch(base+path,{method,redirect:'manual',signal:AbortSignal.timeout(10000),
  ...(method==='GET'||method==='HEAD'?{}:{headers:{'Content-Type':'application/json'},body:'{}'}),...extra});
 const text=await response.text();const type=response.headers.get('content-type')??'';
 let parsed=null;if(type.includes('application/json'))parsed=JSON.parse(text);
 const cache=response.headers.get('cache-control')??'';
 const statusOK=response.status===expectedStatus;
 const noFalseSuccess=expectedStatus<400||parsed?.ok!==true;
 const privateStub=expectedStatus!==501||(cache.includes('no-store')&&parsed?.ok===false);
 const privateSession=(path!=='/api/auth/session'&&expectedStatus!==401)||cache.includes('no-store');
 receipts.push({label,path,method,expected:expectedStatus,actual:response.status,cache,pass:statusOK&&noFalseSuccess&&privateStub&&privateSession});
 }catch(e){receipts.push({label,path,method,expected:expectedStatus,pass:false,error:String(e)})}
};
const start=async(on)=>{
 const flags=['DIVVY_RECURRING_ENABLED','DIVVY_RECURRING_RULES_ENABLED','DIVVY_EXPENSE_EDIT_ENABLED','DIVVY_SETTLEMENT_LEDGER_ENABLED','DIVVY_PROFILE_PAYMENT_METHODS_ENABLED'];
 const env={PATH:process.env.PATH,HOME:process.env.HOME,TMPDIR:process.env.TMPDIR??'/tmp',NEXT_TELEMETRY_DISABLED:'1',NEXT_PUBLIC_SUPABASE_URL:'http://127.0.0.1:54321',NEXT_PUBLIC_SUPABASE_ANON_KEY:'local-build-only',NEXT_PUBLIC_APP_URL:base,SUPABASE_SERVICE_ROLE_KEY:'local-fictitious-service-key',...Object.fromEntries(flags.map(f=>[f,on?'1':'0']))};
 const child=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','--port',String(port)],{stdio:['ignore','inherit','inherit'],env});
 const stopped=new Promise(resolve=>child.once('exit',resolve));
 const label=on?'habilitado':'desabilitado';
 try {
 let ready=false;
 for(let i=0;i<150&&child.exitCode===null;i++){const response=await fetch(base+'/auth/login',{signal:AbortSignal.timeout(500)}).catch(()=>null);if(response?.status===200){await response.text();ready=true;break}await delay(100)}
 assert(ready,'Next local não iniciou');
 for(const f of routeFiles)for(const m of declared(f))await check(label,toPath(f),m,expected(f,m,on));
 for(const [path,m,status,extra] of [
 ['/auth/login','GET',200],['/support','GET',200],['/privacy','GET',200],['/terms','GET',200],['/groups','GET',307],['/admin','GET',307],
 ['/api/auth/session','POST',400,{headers:{Origin:'http://localhost:'+port,'Content-Type':'application/json'},body:'{}'}],
 ['/api/auth/session','POST',403,{headers:{Origin:'https://outside.example.invalid','Content-Type':'application/json'},body:'{}'}],
 ['/api/invites/not-a-token','GET',400],
 ])await check(label,path,m,status,extra);
 }finally{child.kill();await stopped;}
};
try{
 await start(false); await start(true);
}finally{
 await new Promise(resolve=>trap.close(resolve));
 const summary={tree,routeFiles:routeFiles.length,declaredMethods:routeFiles.reduce((n,f)=>n+declared(f).length,0),checks:receipts.length,passed:receipts.filter(r=>r.pass).length,providerHits,receipts};
 fs.writeFileSync(output,JSON.stringify(summary,null,2));
 console.log(JSON.stringify({...summary,receipts:receipts.filter(r=>!r.pass)},null,2));
}
assert.equal(providerHits.length,0,'anonymous requests touched provider');
assert(receipts.every(r=>r.pass),'HTTP contract failures');
