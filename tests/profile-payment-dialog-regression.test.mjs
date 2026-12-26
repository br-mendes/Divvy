import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import * as profile from '../lib/profileSettingsView.ts';
import * as payment from '../lib/paymentMethods.ts';
import * as presentation from '../lib/paymentMethodPresentation.ts';
import { createMutationGate } from '../lib/mutationGate.ts';

const jsx=(type,props)=>({type,props});
function nodes(tree,pred) {
  if(Array.isArray(tree))return tree.flatMap(child=>nodes(child,pred));
  if(!tree?.props)return [];
  return [...(pred(tree)?[tree]:[]),...nodes(tree.props.children,pred)];
}
function text(tree) {
  if(typeof tree==='string')return tree;
  if(Array.isArray(tree))return tree.map(text).join('');
  return tree?.props?text(tree.props.children):'';
}
const user={id:'owner',email:'fixture@example.test',user_metadata:{full_name:'Nome Auth'}};
const trigger={isConnected:true,focus(){}};
const zero=()=>{};
const flush=()=>new Promise(resolve=>setImmediate(resolve));

function harness(path, dependencies={}, suppliedGlobals={}) {
  const states=[], refs=[], effects=[], queue=[];
  let stateIdx=0, refIdx=0, effectIdx=0;
  const calls=[], replies=[], toasts=[];
  const query={};
  for(const method of ['from','select','eq','order','update','upsert','insert','delete']) {
    query[method]=(...args)=>{calls.push([method,...args]);return query;};
  }
  const next=()=>{
    const reply=replies.shift();
    if(reply instanceof Error)return Promise.reject(reply);
    if(reply===undefined)throw Error('Missing synthetic response');
    return Promise.resolve(reply);
  };
  query.maybeSingle=next;query.single=next;
  query.then=(ok,fail)=>next().then(ok,fail);
  function effect(cb,deps) {
    const idx=effectIdx++,old=effects[idx];
    if (!old || !deps || !old.deps || deps.some((v,k)=>!Object.is(v,old.deps[k]))) {
      queue.push(()=>{old?.cleanup?.();effects[idx]={deps,cleanup:cb()};});
    }
  }
  const react={
    useState(init) {
      const idx=stateIdx++;
      if(!(idx in states))states[idx]=typeof init==='function'?init():init;
      return [states[idx],next=>{states[idx]=typeof next==='function'?next(states[idx]):next;}];
    },
    useRef(init){const idx=refIdx++;return refs[idx]??(refs[idx]={current:init});},
    useId:()=> 'fixture',
    useEffect:effect,useLayoutEffect:effect,
  };
  const context={
    exports:{},
    require:name=> ({
      react, 'react/jsx-runtime':{jsx,jsxs:jsx},
      'next/link': 'Link',
      '../../lib/supabase':{supabase:query},
      '@/hooks/useAuth':{useAuth:()=>({user,loading:false})},
      '@/lib/profileSettingsView':profile,
      '../../lib/paymentMethods':payment,
      '../../lib/paymentMethodPresentation':presentation,
      '../../lib/mutationGate':{createMutationGate},
      '../../lib/constants':{POPULAR_BANKS:[{code:'260',name:'Nubank',short:'Nubank'}]},
      '../ui/Button':{Button:'Button'},'../ui/Input':{Input:'Input'},
      '../ui/Modal':{Modal:'Modal'},
      'lucide-react':new Proxy({},{get:(_obj,key)=>String(key)}),
      'react-hot-toast':{default:{success:t=>toasts.push(['success',t]),error:t=>toasts.push(['error',t])}},
      ...dependencies,
    })[name],
    Date,crypto:{randomUUID:()=> '10000000-0000-4000-8000-000000000001'},
    window:{addEventListener:zero,removeEventListener:zero},
    document:{getElementById:()=>null},...suppliedGlobals
  };
  const {outputText}=ts.transpileModule(readFileSync(new URL(path,import.meta.url),'utf8'),{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS}});
  vm.runInNewContext(outputText,context);
  let tree;
  function render(props={},wrapper=true,afterRef) {
    stateIdx=refIdx=effectIdx=0;
    const outer=(context.exports.default??context.exports.Modal)(props);
    tree=wrapper?outer.type(outer.props):outer;
    afterRef?.(tree);
    for(const run of queue.splice(0))run();
    return tree;
  }
  function find(pred){return nodes(tree,pred)[0];}
  function button(label){return find(n=>['Button','button'].includes(n.type)&&text(n)===label)?.props;}
  function submit(){return find(n=>n.type==='form').props.onSubmit({preventDefault(){}});}
  return {render,find,button,submit,calls,replies,toasts,tree:()=>tree};
}

test('ProfileForm rejects a foreign SDK row; no-row fallbacks stay available and receipts cannot promote wrong-user data',async()=>{
  const h=harness('../components/settings/ProfileForm.tsx');
  h.replies.push({data:{id:'other',displayname:'Nome de outro',fullname:'Outro'},error:null});
  h.render();await flush();h.render();
  assert.ok(h.find(n=>n.props.role==='alert'));
  assert.doesNotMatch(text(h.tree()),/Nome de outro/);
  assert.ok(h.calls.some(call=>call[0]==='select'&&call[1]==='id,fullname,displayname'));
  assert.ok(h.calls.some(call=>call[0]==='eq'&&call[1]==='id'&&call[2]==='owner'));
  h.replies.push({data:null,error:null});
  h.button('Tentar novamente').onClick();h.render();await flush();h.render();
  assert.equal(h.find(n=>n.type==='Input'&&n.props.label==='Nome ou Apelido').props.value,'Nome Auth');
  h.find(n=>n.type==='Input'&&n.props.label==='Nome ou Apelido').props.onChange({target:{value:'Nome Novo'}});
  h.render();
  h.replies.push({data:{id:'other',displayname:'Nome Novo'},error:null});
  await h.submit();h.render();
  assert.match(text(h.tree()),/Não foi possível confirmar que o nome foi salvo/);
  assert.equal(h.button('Salvar Alterações').disabled,true);
  h.replies.push({data:{id:'other',displayname:'Nome Novo',fullname:'Nome Novo'},error:null});
  h.button('Conferir nome salvo').onClick();await flush();h.render();
  assert.match(text(h.tree()),/Não foi possível consultar o nome salvo/);
  assert.equal(h.calls.filter(c=>c[0]==='upsert').length,1);
  h.replies.push({data:{id:'owner',displayname:'Nome Novo',fullname:'Nome Novo'},error:null});
  h.button('Conferir nome salvo').onClick();await flush();h.render();
  assert.match(text(h.tree()),/Nome salvo\./);
});
const methodId='10000000-0000-4000-8000-000000000001';
const baseMethod={id:methodId,user_id:'owner',type:'pix',bank_id:null,pix_key_type:'email',is_primary:true,created_at:'2026-12-25T00:00:00Z'};
const fullMethod={...baseMethod,pix_key:'fixture@example.test',agency:null,account_number:null,account_digit:null,account_holder_name:null,account_holder_document:null};

test('PaymentMethodsForm lost create response: only a scoped read enables same-ID retry; mismatched read never confirms', async()=>{
  const h=harness('../components/settings/PaymentMethodsForm.tsx');
  h.replies.push({data:[],error:null,count:0});h.render();await flush();h.render();
  h.button(' Adicionar').onClick({currentTarget:trigger}); h.render();
  h.find(n=>n.type==='select'&&n.props.id==='fixture-pix-type').props.onChange({target:{value:'email'}});
  h.find(n=>n.type==='Input'&&n.props.label==='Chave Pix').props.onChange({target:{value:'fixture@example.test'}});
  h.render();
  h.replies.push(new Error('lost response'));const save=h.submit();await h.submit();await save;h.render();
  assert.match(text(h.tree()),/Confira antes de reenviar/);
  assert.equal(h.button('Reenviar mesmo cadastro').disabled,true);
  assert.equal(h.toasts.length,0);
  assert.equal(h.calls.filter(call=>call[0]==='insert').length,1);
  h.replies.push({data:{...fullMethod,pix_key:'different@example.test'},error:null});
  h.button('Conferir cadastro').onClick();await flush();h.render();
  assert.equal(h.button('Reenviar mesmo cadastro').disabled,true);
  h.button('Fechar sem confirmar').onClick();h.render();
  assert.equal(h.find(n=>n.type==='Modal').props.isOpen,false);
  h.button(' Conferir cadastro pendente').onClick({currentTarget:trigger});h.render();
  assert.equal(h.find(n=>n.props.label==='Chave Pix').props.value,'fixture@example.test');
  h.replies.push({data:null,error:null});
  h.button('Conferir cadastro').onClick();await flush();h.render();
  assert.equal(h.button('Reenviar mesmo cadastro').disabled,false);
  h.replies.push({data:baseMethod,error:null});
  await h.submit();h.render();
  assert.equal(h.find(n=>n.type==='Modal').props.isOpen,false);
  const inserts=h.calls.filter(call=>call[0]==='insert');
  assert.equal(inserts.length,2);
  for(const [,values] of inserts){assert.equal(values.id,methodId);assert.equal(values.user_id,'owner');assert.equal(values.is_visible_in_groups,false);}
  assert.equal(h.toasts.filter(t=>t[0]==='success').length,1);
});

test('legacy Pix type null does not become CPF in the edit form',async()=>{
  const h=harness('../components/settings/PaymentMethodsForm.tsx');
  h.replies.push({data:[{...baseMethod,pix_key_type:null}],error:null,count:1});h.render();await flush();h.render();
  h.replies.push({data:{...fullMethod,pix_key_type:null},error:null});
  h.find(n=>n.props.title==='Editar').props.onClick({currentTarget:trigger});await flush();h.render();
  assert.equal(h.find(n=>n.type==='select'&&n.props.id==='fixture-pix-type').props.value,'');
  await h.submit();h.render();
  assert.match(text(h.tree()),/Selecione o tipo de chave Pix/);
  assert.equal(h.calls.filter(call=>call[0]==='update').length,0);
});

test('Modal uses a named native dialog and requests cancel on Escape or backdrop, never on inner clicks',()=>{
  let cancelCount=0,opened=0,closed=0,focused=0;
  class HTMLElement {isConnected=true;focus(){focused++;}}
  const doc={body:{style:{overflow:'auto'}},activeElement:new HTMLElement()};
  const h=harness('../components/ui/Modal.tsx',{'react-dom':{createPortal:node=>node}}, {document:doc,HTMLElement});
  const dialog={open:false,showModal(){this.open=true;opened++;},close(){this.open=false;closed++;}};
  const tree=h.render({isOpen:true,onClose:()=>cancelCount++,title:'Nova despesa',children:'Conteúdo'},false,n=>{n.props.ref.current=dialog;});
  assert.equal(tree.type,'dialog');
  assert.equal(tree.props['aria-modal'],'true');
  assert.equal(h.find(n=>n.type==='h3').props.id,tree.props['aria-labelledby']);
  assert.equal(h.find(n=>n.props['aria-label']==='Fechar').props.type,'button');
  assert.equal(opened,1);assert.equal(doc.body.style.overflow,'hidden');
  let prevented=0;
  tree.props.onCancel({preventDefault(){prevented++;}});
  tree.props.onClick({target:{},currentTarget:dialog});assert.equal(cancelCount,1);
  tree.props.onClick({target:dialog,currentTarget:dialog});assert.equal(cancelCount,2);
  assert.equal(prevented,1);assert.equal(dialog.open,true,'parent retains control of busy dialog closure');
  h.render({isOpen:false,onClose:()=>cancelCount++,title:'Nova despesa'},false);
  assert.equal(closed,1);assert.equal(focused,1);assert.equal(doc.body.style.overflow,'auto');
});
