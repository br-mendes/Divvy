export type RequestDecision = 'approved' | 'rejected';

export function matchesRecordedDecision(rows: unknown, requestId: string, decision: RequestDecision) {
  if (!Array.isArray(rows)) return false;
  const matches = rows.filter(row => row && typeof row === 'object' && row.id === requestId);
  return matches.length === 1 && matches[0].status === decision;
}
