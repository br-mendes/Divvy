export const attachmentShapes = [
  {group:'divvy_id',expense:'expense_id',bucket:'storage_bucket',path:'storage_path',
    filename:'file_name',mime:'content_type',bytes:'byte_size',actor:'created_by',created:'created_at'},
  {group:'divvyid',expense:'expenseid',bucket:'bucket',path:'path',
    filename:'filename',mime:'mimetype',bytes:'sizebytes',actor:'uploadedbyuserid',created:'createdat'},
] as const;

export type AttachmentShape = typeof attachmentShapes[number];

export function attachmentColumns(s:AttachmentShape) {
  return ['id',s.group,s.expense,s.bucket,s.path,s.filename,s.mime,s.bytes,s.created].join(',');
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
  return Array.isArray(rows) && rows.length===1 && rows[0] && typeof rows[0]==='object' && rows[0].name===path;
}

export const attachmentId=(value:unknown):value is string=>
  typeof value==='string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(value);

// Every returned row, not only its filter, must match the requested scope.
export function confirmedAttachmentRow(s:AttachmentShape,data:unknown,group:string,expense:string,allowLegacy=true) {
  if(!data || typeof data!=='object' || Array.isArray(data)) return null;
  const row=data as Record<string,unknown>;
  if(row[s.group]!==group || row[s.expense]!==expense || !attachmentId(row.id)) return null;
  const normalized=attachmentRow(s,row);
  return scopedAttachmentPath(normalized.bucket,normalized.path,group,expense,allowLegacy)?normalized:null;
}
