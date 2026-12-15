export const attachmentShapes = [
  {group:'divvy_id',expense:'expense_id',bucket:'storage_bucket',path:'storage_path',
    filename:'file_name',mime:'content_type',bytes:'byte_size',actor:'created_by',created:'created_at'},
  {group:'divvyid',expense:'expenseid',bucket:'bucket',path:'path',
    filename:'filename',mime:'mimetype',bytes:'sizebytes',actor:'uploadedbyuserid',created:'createdat'},
] as const;

export type AttachmentShape = typeof attachmentShapes[number];

export function attachmentColumns(s:AttachmentShape) {
  return ['id',s.bucket,s.path,s.filename,s.mime,s.bytes,s.created].join(',');
}

export function attachmentRow(s:AttachmentShape,r:Record<string,unknown>) {
  return {id:r.id,bucket:r[s.bucket],path:r[s.path],filename:r[s.filename],
    mimetype:r[s.mime],sizebytes:r[s.bytes],createdat:r[s.created]};
}

export function scopedAttachmentPath(bucket:unknown,path:unknown,group:string,expense:string,allowLegacy=true) {
  if(typeof path!=='string') return false;
  const prefix=bucket==='expense-attachments'?`${group}/${expense}/`
    :bucket==='receipts'&&allowLegacy?`divvy/${group}/${expense}/`:null;
  if(!prefix || !path.startsWith(prefix)) return false;
  const file=path.slice(prefix.length);
  return /^[a-zA-Z0-9_.-]{1,150}$/.test(file) && file!=='.' && file!=='..';
}
export function attachmentColumnMismatch(error:{code?:string}|null) {
  return error?.code==='42703' || error?.code==='PGRST204';
}

export function confirmedStorageRemoval(rows:unknown,path:string) {
  return Array.isArray(rows) && rows.some(row=>row && typeof row==='object' && row.name===path);
}
