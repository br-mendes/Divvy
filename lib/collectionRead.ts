export type CollectionResult<T> =
  | { kind: 'ready'; rows: T[] }
  | { kind: 'unavailable' }
  | { kind: 'forbidden' }
  | { kind: 'signed-out' }
  | { kind: 'error' };

export type CollectionScope = { divvyId: string; expenseId?: string; reportSignedOut?: boolean };

export async function readCollection<T>(url: string, field: string, signal: AbortSignal,
  missingNote?: string, scope?: CollectionScope): Promise<CollectionResult<T> | undefined> {
  try {
    const response = await fetch(url, { cache: 'no-store', signal });
    if (signal.aborted) return;
    if (scope?.reportSignedOut && response.status === 401) return { kind: 'signed-out' };
    if (scope && response.status === 403) return { kind: 'forbidden' };
    if (!response.ok) return { kind: 'error' };
    const body = await response.json();
    if (signal.aborted) return;
    if (scope && (body?.ok !== true || body.divvyId !== scope.divvyId ||
        (scope.expenseId !== undefined && body.expenseId !== scope.expenseId))) return { kind: 'error' };
    if (body?.ok === false || !Array.isArray(body?.[field])) return { kind: 'error' };
    if (missingNote && body.note === missingNote) return { kind: 'unavailable' };
    return { kind: 'ready', rows: body[field] };
  } catch {
    if (!signal.aborted) return { kind: 'error' };
  }
}
