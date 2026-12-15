const fileTypes = new Set(['image/jpeg','image/png','image/webp','image/gif','image/avif','application/pdf']);
export const attachmentAccept = [...fileTypes].join(',');

export function attachmentFileError(file: {type:string;size:number}) {
  if (!fileTypes.has(file.type)) return 'Selecione um PDF ou uma imagem JPG, PNG, WebP, GIF ou AVIF.';
  if (file.size <= 0) return 'O arquivo selecionado está vazio.';
  if (file.size > 10 * 1024 * 1024) return 'Selecione um arquivo de até 10 MiB.';
  return null;
}

export function attachmentUploadReceipt(responseOk:boolean, body:unknown, path:string) {
  if (!responseOk || !body || typeof body!=='object' || !('ok' in body) || body.ok!==true ||
      !('attachment' in body) || !body.attachment || typeof body.attachment!=='object') return null;
  const row=body.attachment as Record<string,unknown>;
  return row.bucket==='expense-attachments' && row.path===path && typeof row.id==='string' && row.id.trim()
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
