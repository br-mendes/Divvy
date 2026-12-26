import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import ts from 'typescript';
import {readFileSync} from 'node:fs';
import {registerHooks} from 'node:module';
const root=new URL('../',import.meta.url);
const hook=registerHooks({resolve(s,c,next){
  if(s.startsWith('./')&&!s.endsWith('.ts')&&c.parentURL?.startsWith(root.href+'lib/'))return next(s+'.ts',c);
  return next(s,c);
}});
const names=['divvyPaymentReviewView','financialPanelState','settlementHistoryLoad','settlementReport','settlementDecisionDetails','settlementPaymentPresentation','settlementPageSearch','settlement','settlementVisibleHistory','settlementHistory','settlementListing'];
const libs=Object.fromEntries(await Promise.all(names.map(async n=>['@/lib/'+n,await import('../lib/'+n+'.ts')])));
hook.deregister();
const {outputText}=ts.transpileModule(readFileSync(new URL('../components/groups/SettlementPaymentsPanel.tsx',import.meta.url),'utf8'),{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS}});
const group='11111111-1111-1111-1111-111111111111',payer='22222222-2222-2222-2222-222222222222',recipient='33333333-3333-3333-3333-333333333333',
 requestId='44444444-4444-4444-4444-444444444444',other='55555555-5555-5555-5555-555555555555';
const report={id:other,from_user_id:payer,to_user_id:recipient,amount_cents:100,paid_on:'2026-12-14',status:'pending',created_at:'2026-12-14T10:00:00Z',decided_at:null,decided_by:null};
const listing={records:[],nextCursor:null,currentUser:payer,groupId:group,today:'2026-12-14'};
const receipt={record:report,currentUser:payer,groupId:group,requestId};
const jsx=(type,props)=>({type,props});
function findAll(tree,pred) {
 if(Array.isArray(tree))return tree.flatMap(c=>findAll(c,pred));
 if(!tree?.props)return [];
 return [...(pred(tree)?[tree]:[]),...findAll(tree.props.children,pred)];
}
function text(tree) {
 if(typeof tree==='string')return tree;
 if(Array.isArray(tree))return tree.map(text).join('');
 return tree?.props?text(tree.props.children):'';
}
const flush=()=>new Promise(resolve=>setImmediate(resolve));
function harness(){
 const states=[],refs=[],effects=[],runs=[],requests=[],postReplies=[],checkReplies=[];
 let li=0,ri=0,ei=0,ii=0,keyCalls=0,tree;
 const react={
  useState(init){const i=li++;if(!(i in states))states[i]=typeof init==='function'?init():init;return [states[i],v=>{states[i]=typeof v==='function'?v(states[i]):v;}];},
  useRef(init){const i=ri++;return refs[i]??(refs[i]={current:init});},
  useId:()=>String(ii++),
  useEffect(fn,deps){const i=ei++,old=effects[i];if(!old||deps.some((v,j)=>!Object.is(old.deps[j],v)))runs.push(()=>{old?.cleanup?.();effects[i]={deps,cleanup:fn()};});}
 };
 const exports={};
 vm.runInNewContext(outputText,{
   exports, URLSearchParams, AbortController, Map, Intl, crypto:{randomUUID(){keyCalls++;return requestId;}},
   requestAnimationFrame:fn=>fn(),
   require:n=>({react,'react/jsx-runtime':{jsx,jsxs:jsx},'next/navigation':{useSearchParams:()=>new URLSearchParams()},
    '@/hooks/useAuth':{useAuth:()=>({user:{id:payer},loading:false})},...libs})[n],
   fetch:async(url,init)=>{
     requests.push({url,method:init?.method??'GET',body:init?.body,cache:init?.cache});
     if(init?.method==='POST') {
       const reply=postReplies.shift();if(reply instanceof Error)throw reply;
       return reply;
     }
     if(url.includes('?requestId='))return checkReplies.shift();
     return Response.json(listing);
   }
 });
 function render(){li=ri=ei=ii=0;const out=exports.SettlementPaymentsPanel({divvyId:group,archived:false,members:[{userid:payer,email:'a@example.test'},{userid:recipient,email:'b@example.test'}]});
 tree=out.type(out.props);for(const run of runs.splice(0))run();return tree;}
 function find(pred){return findAll(tree,pred)[0]?.props;}
 function button(label){return find(n=>n.type==='button'&&text(n)===label);}
 async function redraw(){render();await flush();render();}
 async function prepare(){
   await redraw();
   button('Informar pagamento').onClick();render();
   find(n=>n.type==='select'&&n.props.name==='recipient').onChange({currentTarget:{value:recipient}});
   find(n=>n.type==='input'&&n.props.name==='amount').onChange({target:{value:'1,00'}});
   render();find(n=>n.type==='form').onSubmit({preventDefault(){}});render();
 }
 return {render,redraw,prepare,button,requests,postReplies,checkReplies,tree:()=>tree,keyCalls:()=>keyCalls};
}
test('lost Acerto creation response: scope-specific GET confirms existing receipt without another POST',async()=>{
 const h=harness();await h.prepare();
 h.postReplies.push(new Error('lost'));
 const click=h.button('Informar este pagamento').onClick;
 click();click();await flush();await h.redraw();
 assert.equal(h.requests.filter(r=>r.method==='POST').length,1);
 assert.equal(h.button('Reenviar mesma tentativa').disabled,true);
 assert.equal(h.button('Editar dados').disabled,true);
 h.checkReplies.push(Response.json({...receipt,groupId:other}));
 h.button('Conferir tentativa').onClick();await flush();h.render();
 assert.equal(h.button('Reenviar mesma tentativa').disabled,true);
 h.checkReplies.push(Response.json(receipt));
 h.button('Conferir tentativa').onClick();await flush();await h.redraw();
 assert.match(text(h.tree()),/Este acerto já foi registrado/);
 assert.equal(h.requests.filter(r=>r.method==='POST').length,1);
 assert.equal(h.keyCalls(),1);
 assert.equal(h.requests.filter(r=>r.url.endsWith('?requestId='+requestId)).length,2);
 assert.equal(JSON.parse(h.requests.find(r=>r.method==='POST').body).actorId,payer);
});
test('receipt 206 is ambiguous; confirmed absence permits only identical request ID to be resent',async()=>{
 const h=harness();await h.prepare();
 h.postReplies.push(Response.json(receipt,{status:206}));
 h.button('Informar este pagamento').onClick();await flush();await h.redraw();
 assert.equal(h.button('Reenviar mesma tentativa').disabled,true);
 h.checkReplies.push(Response.json({...receipt,record:null}));
 h.button('Conferir tentativa').onClick();await flush();h.render();
 assert.equal(h.button('Reenviar mesma tentativa').disabled,false);
 assert.equal(h.button('Editar dados').disabled,true);
 h.postReplies.push(Response.json(receipt,{status:200}));
 h.button('Reenviar mesma tentativa').onClick();await flush();await h.redraw();
 const writes=h.requests.filter(r=>r.method==='POST');
 assert.equal(writes.length,2);assert.equal(writes[0].body,writes[1].body);assert.equal(h.keyCalls(),1);
 assert.match(text(h.tree()),/Este acerto já foi registrado/);
});
