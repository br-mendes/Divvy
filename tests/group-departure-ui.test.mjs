import assert from 'node:assert/strict';
import test from 'node:test';
import { departureRole, readDepartureReceipt, readDepartureStatus } from '../lib/groupDeparture.ts';

const scope = {divvyId:'group-a',userId:'user-a'};
const reply = (body, status=200) => Response.json({ok:true,...scope,...body},{status});

test('membro ou administrador não responsável pode conferir a saída; responsável nunca habilitado', () => {
  const member = {userid: 'USER-A', role:'member'};
  assert.equal(departureRole({}, [member], scope.userId), 'member');
  assert.equal(departureRole({}, [{...member,role:'admin'}], scope.userId), 'member');
  for (const owner of [{creatorid:'user-a'}, {owner_id:'USER-A'}]) {
    assert.equal(departureRole(owner,[member],scope.userId),'owner');
    assert.equal(departureRole(owner,[{...member,role:'admin'}],scope.userId),'owner');
  }
  for (const role of ['owner','unknown','', 'departed']) {
    assert.notEqual(departureRole({}, [{...member,role}],scope.userId),'member');
  }
  assert.equal(departureRole({}, [], scope.userId),'unknown');
  assert.equal(departureRole({}, [member,member], scope.userId),'unknown');
});

test('a conferência só aceita recibo HTTP 200 do grupo e do usuário exatos', async () => {
  for (const state of ['eligible','blocked','left']) {
    assert.deepEqual(await readDepartureStatus(reply({state}),scope),{state,reason:undefined});
  }
  assert.deepEqual(await readDepartureStatus(reply({state:'blocked',reason:'financial'}),scope),{state:'blocked',reason:'financial'});
  assert.deepEqual(await readDepartureStatus(reply({state:'blocked',reason:'owner'}),scope),{state:'blocked',reason:'owner'});
  for (const body of [{state:'eligible',reason:'financial'}, {state:'left',reason:'owner'},
    {state:'blocked',reason:'arbitrary'}, {state:'blocked',reason:null}, {state:'eligible',userId:'other'}, {state:'left',divvyId:'other'},
    {state:'removed'},{ok:false,state:'left'}, {action:'left'}, {state:'left',userId:null}]) {
    assert.equal(await readDepartureStatus(reply(body),scope),null);
  }
  for (const status of [201,202,206,401,403,404,409,503]) {
    assert.equal(await readDepartureStatus(reply({state:'left'},status),scope),null);
  }
  assert.equal(await readDepartureStatus(new Response('html'),scope),null);
});

test('pedido de saída exige recibo de ação exata; nunca confirma status incerto ou genérico', async () => {
  assert.equal(await readDepartureReceipt(reply({action:'left'}),scope),true);
  for (const body of [{action:'left',divvyId:'group-b'}, {action:'left',userId:'other'},
    {state:'left'},{action:'removed'},{ok:false,action:'left'},{}]) {
    assert.equal(await readDepartureReceipt(reply(body),scope),false);
  }
  for (const status of [201,202,206,401,403,404,409,503]) {
    assert.equal(await readDepartureReceipt(reply({action:'left'},status),scope),false);
  }
  assert.equal(await readDepartureReceipt(new Response('html'),scope),false);
});

import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

const input = readFileSync(new URL('../components/groups/GroupDeparture.tsx',import.meta.url),'utf8');
const { outputText } = ts.transpileModule(input,{compilerOptions:{
  jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS,esModuleInterop:false,
}});
const jsx = (type,props)=>({type,props});
function nodes(tree,predicate) {
  if (Array.isArray(tree)) return tree.flatMap(child=>nodes(child,predicate));
  if (!tree?.props) return [];
  return [...(predicate(tree)?[tree]:[]),...nodes(tree.props.children,predicate)];
}
function texts(tree) {
  if (typeof tree === 'string') return tree;
  if (Array.isArray(tree)) return tree.map(texts).join('');
  return tree?.props ? texts(tree.props.children) : '';
}

function harness() {
  const requests=[], replies=[], states=[], refs=[];
  let stateIndex=0, refIndex=0, left=0, shown=0, closed=0, focused=0;
  const exports={};
  vm.runInNewContext(outputText,{
    exports, URLSearchParams, AbortSignal,
    fetch: async (url,init)=>{
      requests.push([url,init.method,init.cache,init.body]);
      const response=replies.shift();
      if (response instanceof Error) throw response;
      return response;
    },
    require: name=>({
      react:{
        useState: initial=>{
          const i=stateIndex++;
          if (!(i in states)) states[i]=initial;
          return [states[i],next=>{states[i]=next;}];
        },
        useRef: initial=>{
          const i=refIndex++;
          return refs[i]??(refs[i]={current:initial});
        },
        useId:()=> 'departure-test',
        useEffect:()=>{},
      },
      'react/jsx-runtime':{jsx,jsxs:jsx},
      '@/lib/groupDeparture':{readDepartureStatus,readDepartureReceipt},
    })[name],
  });
  let tree;
  function render(member=true) {
    stateIndex=refIndex=0;
    tree=exports.GroupDeparture({...scope,member,onLeft:()=>left++});
    for (const n of nodes(tree,n=>n.type==='dialog'||n.type==='p'||n.type==='button')) {
      if (n.props.ref) n.props.ref.current = n.type==='dialog'
        ? {showModal:()=>shown++,close:()=>{closed++;n.props.onClose();}}
        : {focus:()=>focused++};
    }
    return tree;
  }
  function button(label) {
    return nodes(tree,n=>n.type==='button'&&texts(n)===label)[0]?.props;
  }
  function submit() {
    nodes(tree,n=>n.type==='form')[0].props.onSubmit({preventDefault(){}});
  }
  return {render,button,submit,requests,replies,counts:()=>({left,shown,closed,focused})};
}
const settled=()=>new Promise(resolve=>setImmediate(resolve));

test('componente: cancela revisão sem escrita e reconcilia uma resposta de saída perdida só por GET',async()=>{
  const h=harness();
  h.render(false);
  assert.equal(h.button('Verificar se posso sair'),undefined);
  h.render();
  assert.equal(h.button('Confirmar saída').disabled,true);
  h.replies.push(reply({state:'eligible'}));
  h.button('Verificar se posso sair').onClick();
  await settled();h.render();
  assert.equal(h.requests.length,1);
  assert.deepEqual(h.requests[0],['/api/groups/leave?divvyId=group-a','GET','no-store',undefined]);
  assert.equal(h.button('Confirmar saída').disabled,false);
  h.button('Revisar saída').onClick();
  h.button('Voltar sem sair').onClick();
  assert.deepEqual(h.counts(),{left:0,shown:1,closed:1,focused:1});
  assert.equal(h.requests.length,1);
  h.button('Revisar saída').onClick();
  h.replies.push(new Error('resposta perdida'));
  h.submit();h.submit(); // dois submits síncronos nunca geram dois POST.
  await settled();h.render();
  assert.equal(h.requests.length,2);
  assert.deepEqual(h.requests[1],['/api/groups/leave','POST','no-store',JSON.stringify({divvyId:'group-a'})]);
  assert.equal(h.button('Confirmar saída').disabled,true);
  assert.equal(h.button('Revisar saída'),undefined);
  assert.equal(h.counts().left,0);
  assert.equal(h.counts().focused,2); // o estado de reconciliação recebeu foco.
  h.replies.push(reply({state:'left',divvyId:'wrong'}));
  h.button('Conferir situação da saída').onClick();
  await settled();h.render();
  assert.equal(h.counts().left,0);
  assert.equal(h.button('Confirmar saída').disabled,true);
  h.replies.push(reply({state:'left'}));
  h.button('Conferir situação da saída').onClick();
  await settled();
  assert.equal(h.counts().left,1);
  assert.deepEqual(h.requests.map(r=>r[1]),['GET','POST','GET','GET']);
});

test('componente: pendência financeira impede abrir a confirmação e não dispara POST',async()=>{
  const h=harness();h.render();
  h.replies.push(reply({state:'blocked',reason:'financial'}));
  h.button('Verificar se posso sair').onClick();
  await settled();
  const tree=h.render();
  assert.match(texts(tree),/saldo ou pendências financeiras/);
  assert.equal(h.button('Revisar saída'),undefined);
  assert.equal(h.button('Confirmar saída').disabled,true);
  h.submit();
  assert.deepEqual(h.requests.map(r=>r[1]),['GET']);
});

test('componente: confirmação válida aciona saída; nova confirmação depois de incerteza exige revisão explícita',async()=>{
  const h=harness();h.render();
  h.replies.push(reply({state:'eligible'}));
  h.button('Verificar se posso sair').onClick();
  await settled();h.render();
  h.button('Revisar saída').onClick();
  h.replies.push(reply({action:'left',userId:'different'}));
  h.submit();
  await settled();h.render();
  assert.equal(h.counts().left,0);
  h.replies.push(reply({state:'eligible'}));
  h.button('Conferir situação da saída').onClick();
  await settled();h.render();
  assert.deepEqual(h.requests.map(r=>r[1]),['GET','POST','GET']);
  assert.equal(h.counts().left,0);
  h.button('Revisar saída').onClick();
  h.replies.push(reply({action:'left'}));
  h.submit();await settled();
  assert.deepEqual(h.requests.map(r=>r[1]),['GET','POST','GET','POST']);
  assert.equal(h.counts().left,1);
});
