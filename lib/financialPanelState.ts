export function financialActionsBlocked({ archived, busy, loading, loadError }: {
  archived: boolean;
  busy: boolean;
  loading: boolean;
  loadError: string;
}) {
  return archived || busy || loading || Boolean(loadError);
}

export function settlementReceipt(body: unknown, expected?: { id: string; status: string }) {
  if (!body || typeof body !== 'object' || !('record' in body)) return null;
  const record = body.record;
  if (!record || typeof record !== 'object' ||
      !('id' in record) || typeof record.id !== 'string' || !record.id ||
      !('status' in record) || typeof record.status !== 'string' ||
      !['pending','confirmed','rejected','withdrawn'].includes(record.status)) return null;
  if (expected && (record.id !== expected.id || record.status !== expected.status)) return null;
  return { id: record.id, status: record.status };
}

export function balancesPayload(body: unknown) {
  if (!body || typeof body !== 'object') return null;
  if ('ok' in body && body.ok === false) return null;
  const payload = 'data' in body ? body.data : body;
  if (!payload || typeof payload !== 'object' || !('member_balances' in payload) ||
      !Array.isArray(payload.member_balances)) return null;
  return payload;
}
