import test from 'node:test';
import assert from 'node:assert/strict';
import {attachmentFileError, attachmentUploadReceipt,attachmentStorageReceipt,attachmentRemovalReceipt,attachmentDenial,reconcileAttachmentWrite} from '../lib/expenseAttachmentMutation.ts';

test('valida tipo e tamanho sem upload de arquivo vazio ou ativo',()=>{
  assert.equal(attachmentFileError({type:'application/pdf',size:23}),null);
  assert.ok(attachmentFileError({type:'image/svg+xml',size:23}));
  assert.ok(attachmentFileError({type:'application/pdf',size:0}));
  assert.ok(attachmentFileError({type:'image/jpeg',size:10*1024*1024+1}));
});
const scope={divvyId:'g',expenseId:'e'}, path='g/e/file', id='25000000-0000-0000-0000-000000000001';
test('aceita somente confirmação HTTP 201 com escopo, caminho exato e UUID do registro',()=>{
  const valid={ok:true,...scope,attachment:{id,bucket:'expense-attachments',path}};
  assert.equal(attachmentUploadReceipt(201,valid,path,scope),id);
  for(const status of [200,202,206,401,403,503]) assert.equal(attachmentUploadReceipt(status,valid,path,scope),null);
  assert.equal(attachmentUploadReceipt(201,valid,'g/other/file',scope),null);
  assert.equal(attachmentUploadReceipt(201,{ok:true},path,scope),null);
  assert.equal(attachmentUploadReceipt(201,{...valid,expenseId:'other'},path,scope),null);
  assert.equal(attachmentUploadReceipt(201,{...valid,attachment:{...valid.attachment,id:'fake'}},path,scope),null);
});
test('SDK path é derivado da entrada, fullPath precisa confirmar bucket e objeto reais',()=>{
  const bucket='expense-attachments', valid={data:{id,path,fullPath:bucket+'/'+path},error:null};
  assert.equal(attachmentStorageReceipt(valid,bucket,path),true);
  for(const result of [null,{}, {...valid,error:{status:500}}, {...valid,data:null},
    {...valid,data:{id,path}}, {...valid,data:{id,path,fullPath:'receipts/'+path}},
    {...valid,data:{id,path,fullPath:bucket+'/other/'+path}},
    {...valid,data:{id:'bad',path,fullPath:bucket+'/'+path}},
    {...valid,data:{id,path:'other',fullPath:bucket+'/'+path}},
  ]) assert.equal(attachmentStorageReceipt(result,bucket,path),false);
});
test('remoção confirma recibo exato HTTP 200 e distingue perda de sessão ou autorização',()=>{
  const valid={ok:true,...scope,attachmentId:id};
  assert.equal(attachmentRemovalReceipt(200,valid,scope,id),true);
  assert.equal(attachmentRemovalReceipt(204,valid,scope,id),false);
  assert.equal(attachmentRemovalReceipt(200,{...valid,attachmentId:'other'},scope,id),false);
  assert.equal(attachmentDenial({status:401,statusCode:'401'}),401);
  assert.equal(attachmentDenial({statusCode:'403'}),403);
  assert.equal(attachmentDenial({code:'42501'}),403);
  assert.equal(attachmentDenial({status:503}),null);
});
test('reconcilia somente caminho e bucket do envio ou ausência do ID removido',()=>{
 const row={id:'a',bucket:'expense-attachments',path:'g/e/object.pdf',filename:'igual.pdf'};
 assert.equal(reconcileAttachmentWrite({kind:'upload',target:row.path},[row]),true);
 assert.equal(reconcileAttachmentWrite({kind:'upload',target:row.path},[{...row,path:'g/e/different.pdf'}]),false);
 assert.equal(reconcileAttachmentWrite({kind:'upload',target:row.path},[{...row,bucket:'receipts'}]),false);
 assert.equal(reconcileAttachmentWrite({kind:'remove',target:'a'},[row]),false);
 assert.equal(reconcileAttachmentWrite({kind:'remove',target:'b'},[row]),true);
});
