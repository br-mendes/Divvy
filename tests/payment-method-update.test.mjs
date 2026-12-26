import assert from 'node:assert/strict';
import test from 'node:test';
import { updatePaymentMethod, PAYMENT_METHOD_SUMMARY, listPaymentMethods, readPaymentMethodForEdit, createPaymentMethod, paymentMethodValues } from '../lib/paymentMethods.ts';

for (const patch of [
  {type:'pix',pix_key:'synthetic@example.test',pix_key_type:'email',bank_id:null},
  {type:'bank_account',bank_id:'000',agency:'fictional',account_number:'fictional',pix_key:null},
]) {
  test('edita método sintético '+patch.type+' sem timestamp inexistente',async()=>{
    const calls=[];
    const reply={data:{id:'method'},error:null};
    const q={
      from(...args){calls.push(['from',...args]);return q;},
      update(p){assert.equal('updated_at' in p,false);calls.push(['update',p]);return q;},
      eq(...args){calls.push(['eq',...args]);return q;},
      select(columns){calls.push(['select',columns]);return q;},
      single(){return Promise.resolve(reply);},
    };
    assert.deepEqual(await updatePaymentMethod(q,'method','owner',patch),reply);
    assert.deepEqual(calls,[['from','payment_methods'],['update',patch],['eq','id','method'],['eq','user_id','owner'],['select',PAYMENT_METHOD_SUMMARY]]);
  });
}

test('a lista e a confirmação de criação não retornam valores financeiros',async()=>{
  const calls=[];
  const q={};
  for (const m of ['from','select','eq','single','order','insert']) q[m]=(...args)=>{calls.push([m,...args]);return q;};
  await listPaymentMethods(q,'owner');
  await createPaymentMethod(q,{user_id:'owner',type:'pix',is_visible_in_groups:true});
  assert.deepEqual(calls.find(row=>row[0]==='insert'),['insert',{user_id:'owner',type:'pix',is_visible_in_groups:false}]);
  const projections=calls.filter(row=>row[0]==='select').map(row=>row[1]);
  assert.deepEqual(projections,[PAYMENT_METHOD_SUMMARY,PAYMENT_METHOD_SUMMARY]);
  for(const key of ['pix_key','account_number','agency','account_digit','account_holder_name','account_holder_document','*']) {
    assert.equal(PAYMENT_METHOD_SUMMARY.split(',').includes(key),false);
  }
  assert.deepEqual(calls[2],['eq','user_id','owner']);
});
test('detalhes só são consultados para editar um método específico do dono',async()=>{
  const calls=[];
  const q={};
  for (const m of ['from','select','eq','single']) q[m]=(...args)=>{calls.push([m,...args]);return q;};
  await readPaymentMethodForEdit(q,'method','owner');
  assert.ok(calls[1][1].split(',').includes('pix_key'));
  assert.deepEqual(calls.slice(2),[['eq','id','method'],['eq','user_id','owner'],['single']]);
});

const methodInput = {
  type: 'pix', pixKey: '  synthetic@example.test  ', pixKeyType: 'email',
  bankCode: ' 000 ', agency: ' 0123 ', accountNumber: ' 000042 ', accountDigit: ' 0 ',
  holderName: ' Pessoa Sintética ', holderDoc: ' 00000000000 ',
};

test('normaliza Pix, rejeita espaços e limpa dados bancários', () => {
  assert.deepEqual(paymentMethodValues({ ...methodInput, pixKey: '   ' }), { error: 'Informe a chave Pix.' });
  assert.deepEqual(paymentMethodValues(methodInput).values, {
    type: 'pix', pix_key: 'synthetic@example.test', pix_key_type: 'email', bank_id: null,
    agency: null, account_number: null, account_digit: null, account_holder_name: null, account_holder_document: null,
  });
});

test('normaliza conta sem perder zeros, rejeita campos vazios e limpa Pix', () => {
  const bank = { ...methodInput, type: 'bank_account' };
  assert.deepEqual(paymentMethodValues({ ...bank, bankCode: ' ' }), { error: 'Preencha todos os dados bancários.' });
  const { values } = paymentMethodValues(bank);
  assert.deepEqual([values.bank_id, values.agency, values.account_number, values.account_digit], ['000', '0123', '000042', '0']);
  assert.equal(values.pix_key, null);
  assert.equal(values.pix_key_type, null);
});

test('comparação usa os dados de envio: ignora espaços que não seriam salvos sem mascarar diferenças',async()=>{
  const {samePaymentMethodValues}=await import('../lib/paymentMethods.ts');
  const saved=paymentMethodValues(methodInput).values;
  assert.equal(samePaymentMethodValues(saved,paymentMethodValues({...methodInput,pixKey:'synthetic@example.test'}).values),true);
  assert.equal(samePaymentMethodValues(saved,paymentMethodValues({...methodInput,pixKeyType:'random'}).values),false);
  assert.equal(samePaymentMethodValues(saved,paymentMethodValues({...methodInput,type:'bank_account'}).values),false);
  assert.equal(samePaymentMethodValues(null,saved),false);
});

test('tipos legados Pix desconhecidos não podem ser gravados como se fossem CPF', () => {
  for (const kind of [null, '', 'other', '__proto__', 'toString']) {
    assert.deepEqual(paymentMethodValues({...methodInput,pixKeyType:kind}), {error:'Selecione o tipo de chave Pix.'});
  }
  for (const pixKeyType of ['cpf','email','phone','random']) {
    assert.equal(paymentMethodValues({...methodInput,pixKeyType}).values.pix_key_type,pixKeyType);
  }
  assert.deepEqual(paymentMethodValues({...methodInput,type:'unsupported'}), {error:'Selecione um método de pagamento válido.'});
});

test('respostas de métodos exigem dono, tipo, forma, contagem exata e IDs únicos', async () => {
  const {paymentMethodList, paymentMethodSummary, validPaymentMethodEdit, paymentMethodMatches} = await import('../lib/paymentMethods.ts');
  const own={id:'a',user_id:'owner',type:'pix',bank_id:null,pix_key_type:'email',is_primary:false,created_at:'2026-12-25T00:00:00Z'};
  assert.deepEqual(paymentMethodSummary({...own,pix_key:'fixture@example.test'},'owner','a'),{
    id:own.id,type:own.type,bank_id:null,pix_key_type:'email',is_primary:false,created_at:own.created_at
  });
  assert.deepEqual(paymentMethodList([],0,'owner'),[]);
  assert.equal(paymentMethodList([own],1,'owner')?.length,1);
  for(const [rows,count] of [[[],null], [[own],2], [[own,own],2], [[{...own,user_id:'other'}],1], [[{...own,id:''}],1],
    [[{...own,type:'unknown'}],1], [[{...own,pix_key_type:5}],1], [[{...own,bank_id:{}}],1], [[{...own,is_primary:null}],1], [[{...own,created_at:7}],1]]) {
    assert.equal(paymentMethodList(rows,count,'owner'),null);
  }
  assert.equal(paymentMethodSummary(own,'owner','other'),null);
  const expected=paymentMethodValues(methodInput).values;
  const row={...own,...expected};
  assert.equal(validPaymentMethodEdit(row,'owner','a'),true);
  assert.equal(validPaymentMethodEdit({...row,pix_key_type:null},'owner','a'),true, 'legacy nulo é legível, mas só é gravável mediante seleção explícita');
  assert.equal(validPaymentMethodEdit({...row,agency:undefined},'owner','a'),false);
  assert.equal(validPaymentMethodEdit({...row,user_id:'other'},'owner','a'),false);
  assert.equal(paymentMethodMatches(row,'owner','a',expected),true);
  assert.equal(paymentMethodMatches({...row,pix_key:'other@example.test'},'owner','a',expected),false);
});

test('SDK sintético envia filtros do dono e count exact; reconciliação lê somente o ID pendente', async()=>{
  const {createClient}=await import('@supabase/supabase-js');
  const {readCreatedPaymentMethod,paymentMethodList}=await import('../lib/paymentMethods.ts');
  const calls=[];
  const own={id:'fixture',user_id:'owner',type:'pix',bank_id:null,pix_key_type:'email',is_primary:true,created_at:null};
  const db=createClient('http://127.0.0.1:54321','local-test-only',{
    auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},
    global:{fetch:async(url,init)=>{
      calls.push({url:new URL(url),method:init.method,headers:new Headers(init.headers)});
      return Response.json([own],{headers:{'Content-Range':'0-0/1'}});
    }}
  });
  const {data,count,error}=await listPaymentMethods(db,'owner');
  assert.equal(error,null);
  assert.equal(count,1);
  assert.equal(paymentMethodList(data,count,'owner')?.[0].id,'fixture');
  assert.equal(calls[0].method,'GET');
  assert.equal(calls[0].url.searchParams.get('user_id'),'eq.owner');
  assert.match(calls[0].headers.get('prefer'),/count=exact/);
  assert.equal(calls[0].url.searchParams.get('select'), PAYMENT_METHOD_SUMMARY);
  await readCreatedPaymentMethod(db,'fixture','owner');
  assert.equal(calls[1].method,'GET');
  assert.equal(calls[1].url.searchParams.get('user_id'),'eq.owner');
  assert.equal(calls[1].url.searchParams.get('id'),'eq.fixture');
  assert.match(calls[1].url.searchParams.get('select'),/pix_key/);
});
