'use client';

import { useEffect, useReducer, useState } from 'react';
import { readCollection, type CollectionResult, type CollectionScope } from '@/lib/collectionRead';

export function useCollectionRead<T>(url: string | null, field: string, missingNote?: string, scope?: CollectionScope) {
  const [version, reload] = useReducer((n: number) => n + 1, 0);
  const [result, setResult] = useState<{ url: string; version: number; data: CollectionResult<T> }>();
  const divvyId = scope?.divvyId, expenseId = scope?.expenseId, reportSignedOut = scope?.reportSignedOut;
  useEffect(() => {
    if (!url) {
      setResult(undefined);
      return;
    }
    const controller = new AbortController();
    void readCollection<T>(url, field, controller.signal, missingNote, divvyId ? { divvyId, expenseId, reportSignedOut } : undefined).then(data => {
      if (data && !controller.signal.aborted) setResult({ url, version, data });
    });
    return () => controller.abort();
  }, [url, field, missingNote, divvyId, expenseId, reportSignedOut, version]);
  const state = url && result?.url === url && result.version === version
    ? result.data : { kind: 'loading' as const };
  return { state, reload };
}
