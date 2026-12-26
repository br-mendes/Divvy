import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import ts from 'typescript';

// Execute the real TSX event handlers in a deterministic hook fixture. This
// does not claim browser rendering, keyboard or real provider acceptance.
const mock=source=>'data:text/javascript,'+encodeURIComponent(source);
const react=mock(`export const useState=(...a)=>globalThis.attachmentHooks.useState(...a);
export const useRef=(...a)=>globalThis.attachmentHooks.useRef(...a);
export const useId=()=>globalThis.attachmentHooks.useId();
export const useEffect=(...a)=>globalThis.attachmentHooks.useEffect(...a);`);
const jsx=mock('export const Fragment="fragment";export const jsx=(type,props)=>({type,props});export const jsxs=jsx');
const client=mock('export const supabase={auth:{onAuthStateChange:(...args)=>globalThis.attachmentUi.auth(...args)},storage:{from:(...args)=>globalThis.attachmentUi.storage(...args)}}');
const collection=mock('export const useCollectionRead=(...args)=>globalThis.attachmentUi.collection(...args)');
let source=fs.readFileSync(new URL('../components/groups/ExpenseAttachments.tsx',import.meta.url),'utf8')+'\nexport { AttachmentList, AttachmentItem };';
for(const [from,to] of Object.entries({
  react,'@/lib/supabase':client,'./useCollectionRead':collection,
  '@/lib/expenseAttachmentView':new URL('../lib/expenseAttachmentView.ts',import.meta.url).href,
  '@/lib/expenseAttachmentMutation':new URL('../lib/expenseAttachmentMutation.ts',import.meta.url).href,
  '@/lib/mutationGate':new URL('../lib/mutationGate.ts',import.meta.url).href,
  '@/lib/collectionRead':new URL('../lib/collectionRead.ts',import.meta.url).href,
})) source=source.replaceAll("'"+from+"'","'"+to+"'");
const transpiled=ts.transpileModule(source,{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText
 .replaceAll('"react/jsx-runtime"','"'+jsx+'"').replaceAll("'react/jsx-runtime'","'"+jsx+"'");
const {AttachmentList,AttachmentItem}=await import(mock(transpiled));

const divvyId='25000000-0000-0000-0000-000000000010',expenseId='25000000-0000-0000-0000-000000000020',id='25000000-0000-0000-0000-000000000030';
const scope={divvyId,expenseId};
const row={id,bucket:'expense-attachments',path:divvyId+'/'+expenseId+'/old.pdf',filename:'Antigo.pdf',sizebytes:21};
const file=new File(['pdf'],'Novo.pdf',{type:'application/pdf'});
const endpoint='/api/groups/'+divvyId+'/expenses/'+expenseId+'/attachments';
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function fixture(options={}){
  const slots=[],effects=[],calls={upload:[],fetch:[],file:[],review:[],reload:0,unsubscribe:0};
  let index=0,pending=[],state={kind:'ready',rows:[row]},listener,busy=false,tree;
  const oldFetch=globalThis.fetch,oldDocument=globalThis.document,oldService=process.env.NEXT_PUBLIC_SUPABASE_URL;
  globalThis.document={activeElement:null,body:{},getElementById:()=>null};
  process.env.NEXT_PUBLIC_SUPABASE_URL='https://storage.example.test';
  const value=initial=>{const i=index++;if(!slots[i])slots[i]={value:typeof initial==='function'?initial():initial};return slots[i];};
  globalThis.attachmentHooks={
    useState(initial){const slot=value(initial);return [slot.value,next=>{slot.value=typeof next==='function'?next(slot.value):next;}]},
    useRef(initial){return value(()=>({current:initial})).value;},
    useId(){return value('mock-id-'+index).value;},
    useEffect(fn,deps){const i=index++;const previous=effects[i];if(!previous||!deps||deps.some((v,n)=>v!==previous.deps[n])){
      pending.push(()=>{previous?.clean?.();effects[i]={deps,clean:fn()};});
    }},
  };
  globalThis.attachmentUi={
    auth(callback){listener=callback;listener('INITIAL_SESSION',{user:{id:'actor-a'}});return {data:{subscription:{unsubscribe(){calls.unsubscribe++;}}}};},
    storage(bucket){return {upload:async(path,selected,config)=>{
      calls.upload.push([bucket,path,selected,config]);
      if(options.upload)return options.upload(bucket,path,selected);
      return {error:null,data:{id,path,fullPath:bucket+'/'+path}};
    }};},
    collection(url,field,note,scoped){calls.collection={url,field,note,scoped};return {state,reload(){calls.reload++;}};},
  };
  globalThis.fetch=async(url,init)=>{
    calls.fetch.push([url,init?.method??'GET']);
    if(options.fetch)return options.fetch(url,init);
    const body=JSON.parse(init.body);
    return Response.json({ok:true,...scope,attachment:{id,bucket:body.bucket,path:body.path}},{status:201});
  };
  const props={...scope,canManage:true,get busy(){return busy;},setBusy(v){busy=v;},
    onReviewPending(v){calls.review.push(v);},onFileSelected(v){calls.file.push(v);}};
  function render(Comp=AttachmentList,p=props){
    index=0;pending=[];tree=Comp(p);pending.forEach(fn=>fn());return tree;
  }
  const find=(predicate,node=tree)=>{
    if(!node)return null;
    if(Array.isArray(node)){for(const n of node){const found=find(predicate,n??null);if(found)return found;}return null;}
    if(typeof node!=='object')return null;
    if(predicate(node))return node;
    return find(predicate,node.props?.children??null);
  };
  const text=(node=tree)=>Array.isArray(node)?node.map(n=>text(n??null)).join(' '):
    typeof node==='string'||typeof node==='number'?String(node):typeof node==='object'&&node?text(node.props?.children??null):'';
  const button=label=>find(n=>n.type==='button'&&text(n).replace(/\s+/g,' ').trim()===label);
  const select=()=>{render();const input=find(n=>n.type==='input'&&n.props.type==='file');
    input.props.onChange({currentTarget:{files:[file],value:'fake'}});render();};
  const close=()=>{for(const effect of effects) effect?.clean?.();globalThis.fetch=oldFetch;globalThis.document=oldDocument;
    delete globalThis.attachmentHooks;delete globalThis.attachmentUi;
    if(oldService===undefined)delete process.env.NEXT_PUBLIC_SUPABASE_URL;else process.env.NEXT_PUBLIC_SUPABASE_URL=oldService;};
  return {calls,render,find,text,button,select,close,props,setState(next){state=next;},auth(event,session){listener(event,session);}};
}
test('handler de upload veta recibo de bucket errado sem POST, purga seleção e exige nova leitura antes de tentar novamente',async()=>{
  const f=fixture({upload:async(bucket,path)=>({error:null,data:{id,path,fullPath:'receipts/'+path}})});
  try{
    f.select();const send=f.button('Enviar comprovante');send.props.onClick();send.props.onClick();await tick();f.render();
    assert.equal(f.calls.upload.length,1);assert.deepEqual(f.calls.fetch,[]);assert.equal(f.calls.reload,1);
    assert.equal(f.calls.file.at(-1),false);assert.equal(f.calls.review.at(-1),true);
    assert(f.button('Enviar comprovante').props.disabled);assert(f.button('Conferir resultado na lista atualizada'));
    f.button('Conferir resultado na lista atualizada').props.onClick();f.render();
    assert.equal(f.calls.review.at(-1),false);assert(f.button('Enviar comprovante').props.disabled);
    assert.equal(f.calls.upload.length,1);
  }finally{f.close();}
});
test('handler autoriza vínculo apenas após fullPath/id/path exatos; uma escrita POST com upsert false',async()=>{
  const f=fixture();
  try{
    f.select();f.button('Enviar comprovante').props.onClick();await tick();f.render();
    assert.equal(f.calls.upload.length,1);assert.deepEqual(f.calls.upload[0][3],{contentType:'application/pdf',upsert:false});
    assert.deepEqual(f.calls.fetch,[[endpoint,'POST']]);
    assert.match(f.text(),/Comprovante vinculado à despesa/);assert.equal(f.calls.file.at(-1),false);
  }finally{f.close();}
});
test('logout durante upload impede POST tardio e descarta seleção, lista e ação de link',async()=>{
  let resolve;const f=fixture({upload:()=>new Promise(r=>resolve=r)});
  try{
    f.select();f.button('Enviar comprovante').props.onClick();await tick();
    f.auth('SIGNED_OUT',null);f.render();
    assert.match(f.text(),/Entre novamente/);assert(!f.button('Enviar comprovante'));assert.equal(f.calls.file.at(-1),false);
    const p=f.calls.upload[0][1];resolve({error:null,data:{id,path:p,fullPath:'expense-attachments/'+p}});
    await tick();f.render();assert.deepEqual(f.calls.fetch,[]);assert.equal(f.calls.reload,0);
    assert(!f.find(n=>n.type===AttachmentItem));
  }finally{f.close();}
});
test('403 de POST ou listagem purga arquivo, confirmação e os componentes com links; sem repetição de escrita',async()=>{
  const f=fixture({fetch:async()=>Response.json({ok:false},{status:403})});
  try{
    f.select();f.button('Enviar comprovante').props.onClick();await tick();f.render();
    assert.match(f.text(),/Atualize a página/);assert.equal(f.calls.file.at(-1),false);assert.equal(f.calls.review.at(-1),false);
    assert.deepEqual(f.calls.fetch,[[endpoint,'POST']]);assert.equal(f.calls.reload,0);
    assert(!f.find(n=>n.type===AttachmentItem));
  }finally{f.close();}
  const g=fixture();
  try {g.select();g.setState({kind:'forbidden'});g.render();g.render();
    assert.equal(g.calls.file.at(-1),false);assert(!g.find(n=>n.type===AttachmentItem));assert(!g.button('Enviar comprovante'));
  }finally{g.close();}
});
test('download 403 notifica bloqueio do painel e não renderiza link temporário',async()=>{
  const f=fixture({fetch:async()=>Response.json({ok:false},{status:403})});
  try{
    const denies=[];const props={endpoint,row:{id,label:'Antigo.pdf',sizebytes:21},onDenied:status=>denies.push(status)};
    f.render(AttachmentItem,props);f.button('Preparar link para Antigo.pdf').props.onClick();await tick();
    f.render(AttachmentItem,props);assert.deepEqual(denies,[403]);assert(!f.find(n=>n.type==='a'));
    assert.deepEqual(f.calls.fetch,[[endpoint+'/'+id+'/download','GET']]);
  }finally{f.close();}
});
