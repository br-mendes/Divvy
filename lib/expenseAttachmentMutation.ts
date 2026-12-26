const fileTypes = new Set(['image/jpeg','image/png','image/webp','image/gif','image/avif','application/pdf']);
export const attachmentAccept = [...fileTypes].join(',');

export function attachmentFileError(file: {type:string;size:number}) {
  if (!fileTypes.has(file.type)) return 'Selecione um PDF ou uma imagem JPG, PNG, WebP, GIF ou AVIF.';
  if (file.size <= 0) return 'O arquivo selecionado está vazio.';
  if (file.size > 10 * 1024 * 1024) return 'Selecione um arquivo de até 10 MiB.';
  return null;
}

// SDK path is derived from the input; fullPath comes from Storage's Key.
const objectId=(value:unknown):value is string=>typeof value==='string'&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(value);
export function attachmentStorageReceipt(result:unknown,bucket:string,path:string) {
  if(!result || typeof result!=='object' || !('error' in result) || result.error!==null ||
      !('data' in result) || !result.data || typeof result.data!=='object') return false;
  const data=result.data as Record<string,unknown>;
  return objectId(data.id) && data.path===path && data.fullPath===bucket+'/'+path;
}

export function attachmentDenial(error:unknown):401|403|null {
  if(!error || typeof error!=='object') return null;
  const value=error as Record<string,unknown>;
  for(const code of [value.status,value.statusCode,value.code]) {
    if(code===401||code==='401') return 401;
    if(code===403||code==='403'||code==='42501') return 403;
  }
  return null;
}
export function attachmentUploadReceipt(status:number, body:unknown, path:string,scope:{divvyId:string;expenseId:string}) {
  if (status!==201 || !body || typeof body!=='object' || !('ok' in body) || body.ok!==true ||
      !('divvyId' in body) || body.divvyId!==scope.divvyId || !('expenseId' in body) || body.expenseId!==scope.expenseId ||
      !('attachment' in body) || !body.attachment || typeof body.attachment!=='object') return null;
  const row=body.attachment as Record<string,unknown>;
  return row.bucket==='expense-attachments' && row.path===path && objectId(row.id)
    ? row.id : null;
}

export type UncertainAttachmentWrite = {kind:'upload'|'remove';target:string};

export function reconcileAttachmentWrite(change:UncertainAttachmentWrite, refreshed:readonly unknown[]) {
  if (change.kind==='upload') return refreshed.some(candidate=>{
    const row=candidate as {path?:unknown;bucket?:unknown}|null;
    return row?.bucket==='expense-attachments' && row.path===change.target;
  });
  return !refreshed.some(candidate=>(candidate as {id?:unknown}|null)?.id===change.target);
}

export function attachmentRemovalReceipt(status:number,body:unknown,scope:{divvyId:string;expenseId:string},attachmentId:string) {
  if(status!==200 || !body || typeof body!=='object') return false;
  const row=body as Record<string,unknown>;
  return row.ok===true && row.divvyId===scope.divvyId && row.expenseId===scope.expenseId && row.attachmentId===attachmentId;
}
