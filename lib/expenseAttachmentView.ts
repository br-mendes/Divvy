export type ExpenseAttachmentRow = { id: string; label: string; sizebytes: number | null; legacy?: true };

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
    rows.push({
      id: row.id,
      ...(legacy ? { legacy: true as const } : {}),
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

export function attachmentAccess(body: unknown, service: string | undefined, now = Date.now()) {
  if (!body || typeof body !== 'object' || !('ok' in body) || body.ok !== true ||
      !('url' in body) || typeof body.url !== 'string' || !('expiresIn' in body) ||
      typeof body.expiresIn !== 'number' || !Number.isSafeInteger(body.expiresIn) || body.expiresIn <= 0 || !service) return null;
  try {
    const base = new URL(service);
    const url = new URL(body.url);
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    if (url.origin !== base.origin || (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) ||
        url.username || url.password || !/^\/storage\/v1\/object\/sign\/(expense-attachments|receipts)\//.test(url.pathname) ||
        !url.searchParams.get('token')) return null;
    return { href: url.href, expiresAt: now + Math.min(body.expiresIn, 300) * 1000 };
  } catch {
    return null;
  }
}
