export type ExpenseAttachmentRow = { id: string; label: string; sizebytes: number | null; legacy?: true; kind?: AttachmentKind; createdAt?: string; createdTime?: number };

export type AttachmentKind = 'pdf' | 'image' | 'other';
const imageTypes = new Set(['image/jpeg','image/png','image/webp','image/gif','image/avif']);
const dateDisplay = new Intl.DateTimeFormat('pt-BR', {dateStyle:'short',timeStyle:'short',timeZone:'America/Sao_Paulo'});

function attachmentKind(value: unknown): AttachmentKind | undefined {
  if (typeof value !== 'string' || !value.trim()) return undefined;
  const mime=value.trim().toLowerCase();
  return mime==='application/pdf'?'pdf':imageTypes.has(mime)?'image':'other';
}

function attachmentTimestamp(value: unknown) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:[zZ]|[+-]\d{2}(?::?\d{2})?)?$/.test(value)) return null;
  const iso=value.replace(' ','T').replace(/([+-]\d{2})$/, '$1:00');
  if (!/Z$|[+-]\d{2}:?\d{2}$/i.test(iso)) return null;
  const sourceDay=new Date(iso.slice(0,10)+'T00:00:00Z');
  if (!Number.isFinite(sourceDay.valueOf()) || sourceDay.toISOString().slice(0,10)!==iso.slice(0,10)) return null;
  const time=Date.parse(iso);
  return Number.isFinite(time)?time:null;
}

export function attachmentDate(value: unknown) {
  const time=attachmentTimestamp(value);
  return time===null?null:dateDisplay.format(time);
}

const searchable=(s:string)=>s.normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('pt-BR');
export function filterAttachments(rows: ExpenseAttachmentRow[], query: string, type: 'all' | AttachmentKind, source: 'all'|'current'|'legacy' = 'all') {
  const terms=searchable(query).trim().split(/\s+/).filter(Boolean);
  return rows.filter(row=>(type==='all'||type===(row.kind??'other'))
    && (source==='all' || (source==='legacy')===Boolean(row.legacy))
    && terms.every(term=>searchable(row.label).includes(term)));
}

const attachmentNameOrder = new Intl.Collator('pt-BR', {numeric:true, sensitivity:'base'});
export type AttachmentOrder='original'|'name'|'newest'|'oldest';
export function sortAttachmentRows<T extends Pick<ExpenseAttachmentRow,'label'|'createdTime'>>(rows:T[], order:AttachmentOrder|boolean) {
  if (order==='name'||order===true) return [...rows].sort((a,b)=>attachmentNameOrder.compare(a.label,b.label));
  if (order==='original'||order===false) return rows;
  return [...rows].sort((a,b)=>{
    if (a.createdTime===b.createdTime) return 0;
    if (a.createdTime===undefined) return 1;
    if (b.createdTime===undefined) return -1;
    return order==='newest'?b.createdTime-a.createdTime:a.createdTime-b.createdTime;
  });
}

const expiryDisplay=new Intl.DateTimeFormat('pt-BR',{hour:'2-digit',minute:'2-digit',second:'2-digit',timeZone:'America/Sao_Paulo'});
export const attachmentLinkExpiry=(expiresAt:number)=>expiryDisplay.format(expiresAt);


export function expenseAttachmentRows(items: unknown, groupId: string, expenseId: string): ExpenseAttachmentRow[] | null {
  if (!Array.isArray(items)) return null;
  const prefix = groupId + '/' + expenseId + '/';
  const ids = new Set<string>();
  const rows = [];
  for (const row of items) {
    if (!row || typeof row.id !== 'string' || !row.id.trim() || ids.has(row.id) ||
        typeof row.path !== 'string') return null;
    const legacy = row.bucket === 'receipts';
    if ((!legacy && row.bucket !== 'expense-attachments') ||
        !row.path.startsWith(legacy ? 'divvy/' + prefix : prefix)) return null;
    ids.add(row.id);
    const kind=attachmentKind(row.mimetype);
    const createdTime=attachmentTimestamp(row.createdat);
    rows.push({
      id: row.id,
      ...(legacy ? { legacy: true as const } : {}),
      ...(kind ? {kind} : {}),
      ...(createdTime===null ? {} : {createdTime,createdAt:dateDisplay.format(createdTime)}),
      label: typeof row.filename === 'string' && row.filename.trim() ? row.filename : 'Comprovante',
      sizebytes: Number.isSafeInteger(row.sizebytes) && row.sizebytes >= 0 ? row.sizebytes : null,
    });
  }
  return rows;
}

export function attachmentSize(bytes: number | null): string | null {
  if (bytes === null) return null;
  if (bytes < 1024) return bytes + ' B';
  const size = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });
  if (bytes < 1024 * 1024) return size.format(bytes / 1024) + ' KiB';
  return size.format(bytes / (1024 * 1024)) + ' MiB';
}

export function attachmentAccess(body: unknown, service: string | undefined, now = Date.now(), expected?:{bucket:string;path:string}) {
  if (!body || typeof body !== 'object' || !('ok' in body) || body.ok !== true ||
      !('url' in body) || typeof body.url !== 'string' || !('expiresIn' in body) ||
      typeof body.expiresIn !== 'number' || !Number.isSafeInteger(body.expiresIn) || body.expiresIn <= 0 || !service) return null;
  try {
    const base = new URL(service);
    const url = new URL(body.url);
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    if (url.origin !== base.origin || (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) ||
        url.username || url.password || !/^\/storage\/v1\/object\/sign\/(expense-attachments|receipts)\//.test(url.pathname) ||
        !url.searchParams.get('token') || (expected && url.pathname!==`/storage/v1/object/sign/${expected.bucket}/${expected.path}`)) return null;
    return { href: url.href, expiresAt: now + Math.min(body.expiresIn, 300) * 1000 };
  } catch {
    return null;
  }
}
