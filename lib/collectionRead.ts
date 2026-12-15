export type CollectionResult<T> =
  | { kind: 'ready'; rows: T[] }
  | { kind: 'unavailable' }
  | { kind: 'error' };

export async function readCollection<T>(url: string, field: string, signal: AbortSignal,
  missingNote?: string): Promise<CollectionResult<T> | undefined> {
  try {
    const response = await fetch(url, { cache: 'no-store', signal });
    if (signal.aborted) return;
    if (!response.ok) return { kind: 'error' };
    const body = await response.json();
    if (signal.aborted) return;
    if (body?.ok === false || !Array.isArray(body?.[field])) return { kind: 'error' };
    if (missingNote && body.note === missingNote) return { kind: 'unavailable' };
    return { kind: 'ready', rows: body[field] };
  } catch {
    if (!signal.aborted) return { kind: 'error' };
  }
}
