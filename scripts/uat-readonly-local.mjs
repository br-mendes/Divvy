// Local synthetic Auth/Storage UAT only. Does not deploy, seed, or mutate
// financial records. Run in a network-isolated environment; browser routing
// is not a firewall for the Next.js server or the browser's own services.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {lookup} from 'node:dns/promises';

const ack='I_CONFIRM_LOOPBACK_SYNTHETIC_FIXTURES';
const treeFormat=value=>typeof value==='string'&&/^[a-f0-9]{40}$/.test(value);
const uuid=value=>typeof value==='string'&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(value);
const sha=value=>createHash('sha256').update(value).digest('hex');
const shaFormat=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const isFixtureEmail=value=>typeof value==='string'&&/^uat-[a-z0-9-]+@example\.invalid$/.test(value);
function localOrigin(value,app=false){
  const pattern=app?/^http:\/\/(?:localhost|127\.0\.0\.1):[1-9]\d{0,4}$/:/^http:\/\/127\.0\.0\.1:[1-9]\d{0,4}$/;
  assert(typeof value==='string'&&pattern.test(value),'Explicit canonical loopback origin required');
  const url=new URL(value);
  assert.equal(url.origin,value,'Noncanonical origin');
  assert(Number(url.port)<=65535,'Invalid port');
  return url.origin;
}
function manifest(value,sourceTree){
  assert.equal(value?.fixture,'divvy-synthetic-uat-v1');
  assert.equal(value.sourceTree,sourceTree,'Update evidence target only after reviewing the new source');
  const {owner,former,outsider,group,otherGroup,expense,attachment,period,balances,csv}=value;
  const actors=[owner,former,outsider];
  for(const actor of actors)assert(uuid(actor?.id)&&isFixtureEmail(actor?.email),'Fictitious account expected');
  assert.equal(new Set(actors.map(a=>a.id)).size,3);
  assert.equal(new Set(actors.map(a=>a.email)).size,3);
  for(const entry of [group,otherGroup,expense,attachment])assert(uuid(entry?.id));
  assert.equal(new Set([group.id,otherGroup.id,expense.id,attachment.id,...actors.map(a=>a.id)]).size,7);
  assert(group.name.startsWith('UAT - ')&&otherGroup.name.startsWith('UAT - '));
  assert(expense.description.startsWith('UAT - ')&&attachment.filename.startsWith('uat-'));
  assert.equal(attachment.expenseId,expense.id);
  assert(attachment.bucket==='expense-attachments'||attachment.bucket==='receipts');
  assert(typeof attachment.path==='string'&&attachment.path.startsWith((attachment.bucket==='receipts'?'divvy/':'')+group.id+'/'+expense.id+'/'));
  assert(shaFormat(attachment.sha256)&&shaFormat(csv.allSha256)&&shaFormat(csv.datedSha256));
  assert(/^\d{4}-\d{2}-\d{2}$/.test(period.from)&&/^\d{4}-\d{2}-\d{2}$/.test(period.to)&&period.from<=period.to);
  for(const x of [balances.all,balances.dated]){
    assert(Number.isSafeInteger(x.expenses)&&x.expenses>0);
    assert.equal(x.members.length,2);
    assert.deepEqual(x.members.map(m=>m.id).sort(),[owner.id,former.id].sort());
    for(const m of x.members)assert([m.paid,m.owed,m.net,m.adjustment].every(Number.isSafeInteger));
  }
  return value;
}
function policy(url,method,app,provider){
  const target=new URL(url);
  if(![app,provider].includes(target.origin)||target.username||target.password) return 'external';
  if(['GET','HEAD','OPTIONS'].includes(method)){
    if(target.origin===app)return 'local-read';
    return /^\/(auth\/v1|rest\/v1|storage\/v1)\//.test(target.pathname)?'local-read':'forbidden';
  }
  if(method==='POST'&&target.origin===app&&target.pathname==='/api/auth/session'&&!target.search)return 'synthetic-cookie';
  if(method==='POST'&&target.origin===provider){
    if(target.pathname==='/auth/v1/token'&&['password','refresh_token'].includes(target.searchParams.get('grant_type')))return 'synthetic-auth';
    if(target.pathname==='/auth/v1/logout')return 'synthetic-auth';
    if(target.pathname==='/rest/v1/userprofiles'&&target.searchParams.get('on_conflict')==='id')return 'mock-profile';
  }
  if(target.origin===app&&target.pathname.startsWith('/_vercel/'))return 'telemetry';
  return 'forbidden';
}
function safeProfile(req,actor){
  const body=req.body;
  const rows=Array.isArray(body)?body:[body];
  return rows.length===1&&rows[0]?.id===actor.id&&rows[0]?.email===actor.email&&
    /resolution=ignore-duplicates/.test(req.prefer||'');
}
// The JWT is parsed only to narrow the permitted synthetic callback. The
// local Supabase server must still verify its signature/session. No token is
// printed or persisted by this guard.
function safeSession(req,actor,app,provider){
  if(req.origin!==app||req.contentType?.split(';')[0].trim()!=='application/json')return false;
  const body=req.body;
  if(!body||typeof body!=='object'||Array.isArray(body)||
      Object.keys(body).sort().join(',')!=='access_token,refresh_token')return false;
  const {access_token,refresh_token}=body;
  if(typeof access_token!=='string'||access_token.length>16384||
      !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(access_token)||
      typeof refresh_token!=='string'||!refresh_token.length||refresh_token.length>4096||/\s|[\x00-\x1f\x7f]/.test(refresh_token))return false;
  try{
    const claims=JSON.parse(Buffer.from(access_token.split('.')[1],'base64url').toString('utf8'));
    if(claims?.sub!==actor.id)return false;
    if(typeof claims.iss==='string'&&/^https?:/i.test(claims.iss)&&new URL(claims.iss).origin!==provider)return false;
    return true;
  }catch{return false;}
}
function selfTest(){
  const app=localOrigin('http://localhost:38191',true),provider=localOrigin('http://127.0.0.1:54321');
  assert.equal(localOrigin('http://127.0.0.1:38191',true),'http://127.0.0.1:38191');
  assert.throws(()=>localOrigin('http://localhost:54321'));
  for(const bad of ['https://divvyapp.online','http://localhost.evil.test:38191','http://127.1:38191','http://127.0.0.1:38191/path','http://127.0.0.1:38191@other.test','http://127.0.0.1:80','http://127.0.0.1:65536'])
    assert.throws(()=>localOrigin(bad,true));
  assert.equal(policy(app+'/api/groups','POST',app,provider),'forbidden');
  assert.equal(policy(app+'/api/auth/session','POST',app,provider),'synthetic-cookie');
  assert.equal(policy(app+'/api/auth/session?other=1','POST',app,provider),'forbidden');
  assert.equal(policy(provider+'/rest/v1/rpc/divvy_leave_group','POST',app,provider),'forbidden');
  assert.equal(policy(provider+'/storage/v1/object/expense-attachments/x','POST',app,provider),'forbidden');
  assert.equal(policy(provider+'/auth/v1/token?grant_type=password','POST',app,provider),'synthetic-auth');
  assert.equal(policy(provider+'/auth/v1/token?grant_type=refresh_token','POST',app,provider),'synthetic-auth');
  assert.equal(policy(provider+'/auth/v1/admin/users','POST',app,provider),'forbidden');
  assert.equal(policy(provider+'/rest/v1/userprofiles?on_conflict=id','POST',app,provider),'mock-profile');
  assert.equal(policy('https://divvyapp.online/api/groups','GET',app,provider),'external');
  assert.equal(policy('http://127.0.0.1:9999/','GET',app,provider),'external');
  const actor={id:'00000000-0000-0000-0000-000000000001',email:'uat-owner@example.invalid'};
  assert(safeProfile({body:actor,prefer:'resolution=ignore-duplicates'},actor));
  assert(!safeProfile({body:{...actor,email:'wrong@example.invalid'},prefer:'resolution=ignore-duplicates'},actor));
  assert(!safeProfile({body:[actor,actor],prefer:'resolution=ignore-duplicates'},actor));
  const token=(sub,iss=provider+'/auth/v1')=>'e30.'+Buffer.from(JSON.stringify({sub,iss})).toString('base64url')+'.c2ln';
  const session={origin:app,contentType:'application/json',body:{access_token:token(actor.id),refresh_token:'synthetic-refresh'}};
  assert(safeSession(session,actor,app,provider));
  assert(!safeSession({...session,origin:'http://127.0.0.1:38191'},actor,app,provider));
  assert(!safeSession({...session,contentType:'text/plain'},actor,app,provider));
  assert(!safeSession({...session,body:{...session.body,access_token:token('other')}},actor,app,provider));
  assert(!safeSession({...session,body:{...session.body,access_token:token(actor.id,'https://other.example/auth/v1')}},actor,app,provider));
  assert(!safeSession({...session,body:{...session.body,access_token:'fake'}},actor,app,provider));
  assert(!safeSession({...session,body:{...session.body,refresh_token:'bad token'}},actor,app,provider));
  console.log('PASS: network and synthetic profile policy self-checks only; no browser or Auth run');
}
if(process.argv[2]==='--self-test'){selfTest();process.exit(0);}
assert.equal(process.argv[2],'--run','Use --self-test or --run with explicit isolated setup');
assert.equal(process.env.DIVVY_UAT_ACK,ack,'Missing isolated-fixture acknowledgement');
const app=localOrigin(process.env.DIVVY_UAT_APP_ORIGIN,true),provider=localOrigin(process.env.DIVVY_UAT_SUPABASE_ORIGIN);
assert.notEqual(app,provider);
assert.notEqual(new URL(app).port,new URL(provider).port,'Use distinct app/provider ports');
if(new URL(app).hostname==='localhost'){
  const addresses=await lookup('localhost',{all:true});
  assert(addresses.length>0&&addresses.every(a=>a.address==='127.0.0.1'||a.address==='::1'),'localhost must resolve only to loopback');
}
const sourceTree=process.env.DIVVY_UAT_CONTRACT_TREE;
assert(treeFormat(sourceTree),'Explicit reviewed contract tree required');
const fixture=manifest(JSON.parse(await readFile(process.env.DIVVY_UAT_MANIFEST,'utf8')),sourceTree);
const {owner,former,outsider,group,otherGroup,expense,attachment,period,balances,csv}=fixture;
const engine=process.env.DIVVY_UAT_ENGINE,viewportName=process.env.DIVVY_UAT_VIEWPORT;
assert(['chromium','firefox','webkit'].includes(engine)&&['desktop','mobile'].includes(viewportName));
const passwords={
  owner:process.env.DIVVY_UAT_OWNER_PASSWORD,former:process.env.DIVVY_UAT_FORMER_PASSWORD,outsider:process.env.DIVVY_UAT_OUTSIDER_PASSWORD,
};
assert(Object.values(passwords).every(p=>typeof p==='string'&&p.length>=8),'Synthetic passwords required');
const modulePath=process.env.DIVVY_UAT_PLAYWRIGHT_MODULE;
assert(modulePath,'Provide local Playwright package entry, e.g. private node_modules/playwright/index.mjs');
const resultPath=process.env.DIVVY_UAT_RESULT;
assert(resultPath,'Provide new private result file');
const automation=await import(pathToFileURL(resolve(modulePath)).href);
const browserType=automation[engine]??automation.default?.[engine];
assert(browserType,'Unsupported Playwright browser');
const observedBuildTree=process.env.DIVVY_UAT_BUILD_TREE;
assert(treeFormat(observedBuildTree),'Record the tree of the verified local build');
const result={reviewedContractTree:sourceTree,operatorRecordedBuildTree:observedBuildTree,engine,viewport:viewportName,stages:[],externalBlocked:0,telemetryBlocked:0,forbiddenBlocked:0,mockedProfileUpserts:0,syntheticAuthRequests:0,syntheticCookieRequests:0,websocketsBlocked:0,passed:false};
let browser,currentStage='launch';
function passed(label){result.stages.push({label,status:'PASS'});}
const dateQuery=new URLSearchParams(period).toString();
const groupPath='/groups/'+group.id,apiGroup='/api/groups/'+group.id,apiOther='/api/groups/'+otherGroup.id;
const csvPath=apiGroup+'/expenses/export.csv';
const attachmentPath=apiGroup+'/expenses/'+expense.id+'/attachments';
const balancePath=apiGroup+'/balances';
const viewport=viewportName==='mobile'?{width:375,height:667}:{width:1280,height:800};
function cachePrivate(response){assert.match(response.cache||'',/no-store/);}
async function read(page,path,binary=false){
  // The browser's cookie/session flow, not an out-of-band privileged API client.
  return page.evaluate(async ({path,binary})=>{
    const r=await fetch(path,{cache:'no-store',redirect:'error',credentials:'same-origin'});
    return {status:r.status,cache:r.headers.get('cache-control'),type:r.headers.get('content-type'),disposition:r.headers.get('content-disposition'),
      ...(binary?{bytes:Array.from(new Uint8Array(await r.arrayBuffer()))}:{body:await r.json().catch(()=>null)})};
  },{path,binary});
}
function assertBalance(response,expected,basis){
  assert.equal(response.status,200);cachePrivate(response);
  const b=response.body;
  assert(b?.ok===true&&b.divvyId===group.id);
  assert.equal(b.total_expenses,expected.expenses);
  assert.equal(b.settlement?.basis,basis);
  assert.equal(b.member_balances.length,expected.members.length);
  for(const m of expected.members){
    const row=b.member_balances.find(x=>x.user_id===m.id);
    assert(row&&row.email==='');
    assert.equal(row.former===true,m.id===former.id);
    if(m.id===former.id)assert.match(row.full_name,/^Ex-integrante/);
    for(const [key,value] of [['total_paid',m.paid],['total_owes',m.owed],['net_balance',m.net],['confirmed_adjustment',m.adjustment]])
      assert.equal(Math.round(row[key]*100),value);
  }
  assert.equal(b.settlement.historicalOnly===true,basis==='expenses_only'&&b.settlement.transfers.some(t=>t.fromUserId===former.id||t.toUserId===former.id));
}
async function visible(locator){await locator.waitFor({state:'visible',timeout:15000});}
async function newSession(actor,role){
  const context=await browser.newContext({viewport,hasTouch:viewportName==='mobile',locale:'pt-BR',timezoneId:'America/Sao_Paulo',
    serviceWorkers:'block',acceptDownloads:true,ignoreHTTPSErrors:false});
  assert(typeof context.routeWebSocket==='function','Playwright routeWebSocket required');
  await context.routeWebSocket('**/*',ws=>{result.websocketsBlocked++;ws.close();});
  const injected=new Map();
  // All requests are fetched without automatic redirects. This prevents an
  // allowed local server's 30x from sending cookies/requests off-origin.
  await context.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url()),method=req.method();
    const disposition=policy(req.url(),method,app,provider);
    if(disposition==='external'){result.externalBlocked++;return route.abort();}
    if(disposition==='forbidden'){result.forbiddenBlocked++;return route.abort();}
    if(disposition==='telemetry'){result.telemetryBlocked++;return route.abort();}
    if(disposition==='mock-profile'){
      let body;try{body=req.postDataJSON();}catch{}
      if(!safeProfile({body,prefer:req.headers().prefer},actor)){result.forbiddenBlocked++;return route.abort();}
      result.mockedProfileUpserts++;
      return route.fulfill({status:201,headers:{'Access-Control-Allow-Origin':app,'Access-Control-Allow-Credentials':'true'},body:''});
    }
    if(disposition==='synthetic-cookie'){
      let body;try{body=req.postDataJSON();}catch{}
      const headers=req.headers();
      if(!safeSession({body,origin:headers.origin,contentType:headers['content-type']},actor,app,provider)){
        result.forbiddenBlocked++;return route.abort();
      }
      result.syntheticCookieRequests++;
    }
    if(disposition==='synthetic-auth'){
      if(url.pathname==='/auth/v1/token'&&url.searchParams.get('grant_type')==='password'){
        let body;try{body=req.postDataJSON();}catch{}
        if(body?.email!==actor.email){result.forbiddenBlocked++;return route.abort();}
      }
      result.syntheticAuthRequests++;
    }
    if(method==='GET'&&url.origin===app&&injected.has(url.pathname)){
      const status=injected.get(url.pathname);injected.delete(url.pathname);
      return route.fulfill({status,contentType:'application/json',headers:{'Cache-Control':'private, no-store'},body:JSON.stringify({ok:false,message:'Falha sintética de homologação.'})});
    }
    try{
      const response=await route.fetch({maxRedirects:0,maxRetries:0,timeout:15000});
      const location=response.headers().location;
      if(response.status()>=300&&response.status()<400&&location&&!([app,provider].includes(new URL(location,req.url()).origin))){
        result.externalBlocked++;return route.abort();
      }
      await route.fulfill({response});
    }catch{await route.abort().catch(()=>{});}
  });
  const page=await context.newPage();
  await page.goto(app+'/auth/login?redirect='+encodeURIComponent(role==='owner'?groupPath:'/groups'),{waitUntil:'domcontentloaded'});
  await visible(page.getByRole('heading',{name:'Bem-vindo ao Divvy'}));
  await page.locator('input[name=email]').fill(actor.email);
  await page.locator('input[name=password]').fill(passwords[role]);
  await page.getByRole('button',{name:'Fazer login',exact:true}).click();
  await page.waitForURL(url=>url.origin===app&&!url.pathname.startsWith('/auth/'),{timeout:20000});
  const auth=await read(page,'/api/auth/session');
  assert.equal(auth.status,200);assert.equal(auth.body?.authenticated,true);
  return {context,page,injected};
}
try{
  browser=await browserType.launch({headless:true,...(engine==='chromium'?{chromiumSandbox:true}:{})}); // keep browser security and sandbox
  currentStage='owner-login-and-scope';
  const session=await newSession(owner,'owner');
  const {page,context,injected}=session;
  await visible(page.getByRole('heading',{name:group.name,exact:true}));
  assert(await page.getByRole('button',{name:'+ Nova despesa'}).isDisabled(),'Archived group must not create a new expense');
  const listing=await read(page,'/api/groups');
  assert.equal(listing.status,200);cachePrivate(listing);
  assert.deepEqual(listing.body.groups.map(g=>g.id),[group.id]);
  const detail=await read(page,apiGroup);
  assert.equal(detail.status,200);cachePrivate(detail);
  assert.equal(detail.body.group.id,group.id);assert.equal(detail.body.group.isarchived,true);
  assert.equal(detail.body.userId,owner.id);assert.deepEqual(detail.body.members.map(m=>m.userid),[owner.id]);
  const cross=await read(page,apiOther);
  assert([403,404].includes(cross.status)&&cross.body?.ok===false);
  passed(currentStage);

  currentStage='historical-balances-and-calendar';
  if(viewportName==='mobile')await page.getByLabel('Seção do grupo').selectOption('balances');
  else await page.getByRole('link',{name:'Saldos',exact:true}).click();
  await visible(page.getByText('Ex-integrante · somente histórico',{exact:true}));
  assertBalance(await read(page,balancePath),balances.all,'confirmed_payments');
  await page.goto(app+groupPath+'?tab=balances&'+dateQuery,{waitUntil:'domcontentloaded'});
  await visible(page.getByText('Ex-integrante · somente histórico',{exact:true}));
  assertBalance(await read(page,balancePath+'?'+dateQuery),balances.dated,'expenses_only');
  passed(currentStage);

  currentStage='transport-failure-recovery-no-old-balance';
  for(const [status,message] of [[503,/Não foi possível consultar os saldos/],[401,/Sua sessão não está disponível/]]){
    injected.set(balancePath,status);
    await page.getByRole('button',{name:'Atualizar saldos'}).click();
    await visible(page.getByRole('alert').filter({hasText:message}));
    assert.equal(await page.getByText('Ex-integrante · somente histórico',{exact:true}).count(),0);
    await page.getByRole('button',{name:'Tentar novamente',exact:true}).click();
    await visible(page.getByText('Ex-integrante · somente histórico',{exact:true}));
  }
  passed(currentStage);

  currentStage='csv-bytes-and-browser-download';
  for(const [query,expected] of [['',csv.allSha256],['?'+dateQuery,csv.datedSha256]]){
    const response=await read(page,csvPath+query,true);
    assert.equal(response.status,200);cachePrivate(response);assert.match(response.type,/^text\/csv/);assert.match(response.disposition,/^attachment;/);
    assert.equal(sha(Buffer.from(response.bytes)),expected,'CSV differs from independent fixture oracle');
  }
  await page.getByLabel('Escopo da exportação').selectOption('all');
  const downloadEvent=page.waitForEvent('download');
  await page.getByRole('button',{name:'Exportar CSV'}).click();
  const downloaded=await downloadEvent;
  assert.equal(downloaded.suggestedFilename(),'divvy-despesas-'+group.id+'.csv');
  assert.equal(sha(await readFile(await downloaded.path())),csv.allSha256);
  await downloaded.delete();
  passed(currentStage);

  currentStage='storage-read-only-signed-bytes';
  await page.goto(app+groupPath+'?tab=expenses',{waitUntil:'domcontentloaded'});
  const card=page.locator('article').filter({hasText:expense.description});
  await visible(card);await card.getByRole('button',{name:'Ver comprovantes'}).click();
  await visible(card.getByText(attachment.filename,{exact:true}));
  assert.equal(await card.getByRole('button',{name:/Remover/}).count(),0);
  await card.getByRole('button',{name:'Preparar link para '+attachment.filename}).click();
  const anchor=card.getByRole('link',{name:'Abrir '+attachment.filename+' em nova aba'});
  await visible(anchor);
  const href=await anchor.getAttribute('href');
  assert.equal(new URL(href).origin,provider);
  assert.equal(new URL(href).pathname,'/storage/v1/object/sign/'+attachment.bucket+'/'+attachment.path);
  const object=await read(page,href,true);
  assert.equal(object.status,200);assert.equal(sha(Buffer.from(object.bytes)),attachment.sha256,'Storage bytes differ');
  // Actual session loss in this browser: clear local session, not provider
  // deletion/revocation. This cannot invalidate links already issued.
  passed(currentStage);
  currentStage='mobile-layout-and-browser-session-loss';
  const size=await page.evaluate(()=>({w:document.documentElement.scrollWidth,v:document.documentElement.clientWidth}));
  assert(size.w<=size.v+1,'Horizontal page overflow');
  await page.evaluate(()=>{localStorage.clear();sessionStorage.clear();});
  await context.clearCookies();
  await page.goto(app+groupPath,{waitUntil:'domcontentloaded'});
  await page.waitForURL(url=>url.origin===app&&url.pathname==='/auth/login',{timeout:15000});
  assert.equal((await read(page,apiGroup)).status,401);
  assert.equal((await read(page,csvPath,true)).status,401);
  assert.equal(await page.getByRole('link',{name:'Abrir '+attachment.filename+' em nova aba'}).count(),0);
  passed(currentStage);
  await context.close();

  for(const [actor,role,expectedGroups] of [[former,'former',[]],[outsider,'outsider',[otherGroup.id]]]){
    currentStage=role+'-scope-and-object-denial';
    const {page,context}=await newSession(actor,role);
    const listing=await read(page,'/api/groups');assert.equal(listing.status,200);
    assert.deepEqual(listing.body.groups.map(g=>g.id),expectedGroups);
    for(const path of [apiGroup,balancePath,csvPath,attachmentPath,attachmentPath+'/'+attachment.id+'/download']){
      const result=await read(page,path);
      assert([403,404].includes(result.status)&&result.body?.ok===false);
      assert.equal(result.disposition,null);
      assert(!result.body.url&&!result.body.members&&!result.body.attachments);
    }
    if(role==='former'){
      const receipt=await read(page,'/api/groups/leave?divvyId='+group.id);
      assert.equal(receipt.status,200);assert.equal(receipt.body?.state,'left');
      assert.equal(receipt.body?.divvyId,group.id);assert.equal(receipt.body?.userId,former.id);
    }
    await page.goto(app+groupPath,{waitUntil:'domcontentloaded'});
    await visible(page.getByRole('alert').filter({hasText:/Grupo indisponível ou sem acesso/}));
    assert.equal(await page.getByRole('heading',{name:group.name,exact:true}).count(),0);
    await context.close();passed(currentStage);
  }
  currentStage='no-business-mutation-request';
  assert.equal(result.forbiddenBlocked,0,'Unexpected business mutation request was blocked');
  passed(currentStage);result.passed=true;
}catch{
  // Do not expose a provider token, password, signed URL, screenshot or HTML,
  // including via a browser error call log.
  result.stages.push({label:currentStage,status:'FAIL'});
  process.exitCode=1;
}finally{
  await browser?.close();
  await writeFile(resultPath,JSON.stringify(result,null,2)+'\n',{flag:'wx',mode:0o600});
  console.log(result.passed?'PASS: local synthetic UAT (not production)':'FAIL: '+currentStage+'; see private stage receipt');
}
