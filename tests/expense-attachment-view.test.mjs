import assert from 'node:assert/strict';
import test from 'node:test';
import { attachmentAccess, attachmentSize, expenseAttachmentRows } from '../lib/expenseAttachmentView.ts';

test('only displays entries for this expense and omits raw storage paths', () => {
  const row = {id:'a', bucket:'expense-attachments', path:'g/e/object', filename:null, sizebytes:23};
  assert.deepEqual(expenseAttachmentRows([row], 'g', 'e'), [{id:'a', label:'Comprovante', sizebytes:23}]);
  assert.deepEqual(expenseAttachmentRows([], 'g', 'e'), []);
  assert.equal(expenseAttachmentRows([row], 'g', 'other'), null);
  assert.equal(expenseAttachmentRows([row,row], 'g', 'e'), null);
  assert.equal(attachmentSize(23), '23 B');
  assert.equal(attachmentSize(1536), '1,5 KiB');
  assert.equal(attachmentSize(null), null);
});

test('opens only a signed attachment address on the configured storage origin', () => {
  const home = 'https://storage.example.test';
  const path = '/storage/v1/object/sign/expense-attachments/g/e/file.pdf?token=fixture';
  const body = {ok:true, url:home+path, expiresIn:300};
  assert.deepEqual(attachmentAccess(body, home, 1000), {href:home+path, expiresAt:301000});
  assert.equal(attachmentAccess({...body, url:'https://other.example.test'+path}, home), null);
  assert.equal(attachmentAccess({...body, url:home+'/auth/login'}, home), null);
  assert.equal(attachmentAccess({...body, url:home+path.split('?')[0]}, home), null);
  assert.equal(attachmentAccess({...body, expiresIn:0}, home), null);
});

test('exibe data em Brasília, classifica tipo informado e busca por nome ignorando acentos', async () => {
  const {attachmentDate,filterAttachments}=await import('../lib/expenseAttachmentView.ts');
  assert.equal(attachmentDate('2026-12-15 01:30:00'),null);
  assert.match(attachmentDate('2026-12-15T01:30:00Z'),/14\/12\/2026/);
  assert.equal(attachmentDate('2026-02-30T08:00:00Z'),null);
  const base={bucket:'expense-attachments',path:'g/e/fixture',sizebytes:20};
  const rows=expenseAttachmentRows([
    {...base,id:'1',filename:'Café pago.pdf',mimetype:'application/pdf',createdat:'2026-12-15T01:30:00Z'},
    {...base,id:'2',filename:'Café.PNG',mimetype:'image/png'},
  ],'g','e');
  assert.deepEqual(filterAttachments(rows,'cafe pago','all').map(row=>row.id),['1']);
  assert.deepEqual(filterAttachments(rows,'cafe','image').map(row=>row.id),['2']);
  assert.equal(filterAttachments(rows,'cafe','other').length,0);
});
