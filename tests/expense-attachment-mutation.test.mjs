import test from 'node:test';
import assert from 'node:assert/strict';
import {attachmentFileError, attachmentUploadReceipt,reconcileAttachmentWrite} from '../lib/expenseAttachmentMutation.ts';

test('valida tipo e tamanho sem upload de arquivo vazio ou ativo',()=>{
  assert.equal(attachmentFileError({type:'application/pdf',size:23}),null);
  assert.ok(attachmentFileError({type:'image/svg+xml',size:23}));
  assert.ok(attachmentFileError({type:'application/pdf',size:0}));
  assert.ok(attachmentFileError({type:'image/jpeg',size:10*1024*1024+1}));
});
test('aceita somente confirmação com o caminho exato e id real',()=>{
  const path='g/e/file';
  const valid={ok:true,attachment:{id:'r',bucket:'expense-attachments',path}};
  assert.equal(attachmentUploadReceipt(true,valid,path),'r');
  assert.equal(attachmentUploadReceipt(false,valid,path),null);
  assert.equal(attachmentUploadReceipt(true,valid,'g/other/file'),null);
  assert.equal(attachmentUploadReceipt(true,{ok:true},path),null);
});

test('reconcilia somente caminho e bucket do envio ou ausência do ID removido',()=>{
 const row={id:'a',bucket:'expense-attachments',path:'g/e/object.pdf',filename:'igual.pdf'};
 assert.equal(reconcileAttachmentWrite({kind:'upload',target:row.path},[row]),true);
 assert.equal(reconcileAttachmentWrite({kind:'upload',target:row.path},[{...row,path:'g/e/different.pdf'}]),false);
 assert.equal(reconcileAttachmentWrite({kind:'upload',target:row.path},[{...row,bucket:'receipts'}]),false);
 assert.equal(reconcileAttachmentWrite({kind:'remove',target:'a'},[row]),false);
 assert.equal(reconcileAttachmentWrite({kind:'remove',target:'b'},[row]),true);
});
