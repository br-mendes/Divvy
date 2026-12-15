export type RequestDecision = 'approved' | 'rejected';

export function recordedFinalRequestStatus(rows: unknown, requestId: string): RequestDecision | 'cancelled' | null {
  if (!Array.isArray(rows)) return null;
  const matches = rows.filter(row => row && typeof row === 'object' && row.id === requestId);
  if (matches.length !== 1) return null;
  const status = matches[0].status;
  return status === 'approved' || status === 'rejected' || status === 'cancelled' ? status : null;
}

export function matchesRecordedDecision(rows: unknown, requestId: string, decision: RequestDecision) {
  return recordedFinalRequestStatus(rows, requestId) === decision;
}
