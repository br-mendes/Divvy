export type ExpenseCreateAttempt = { owner: string; group: string; key: string; body: string; storageKey: string };

export function isExpenseRequestKey(value: string): boolean {
  return /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
}

// Retain only a per-session key for a matching payload, never expense details.
export async function beginExpenseCreateAttempt(owner: string, group: string, body: string): Promise<ExpenseCreateAttempt> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(body));
  const fingerprint = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
  const storageKey = `divvy:expense-create:${owner}:${group}:${fingerprint}`;
  let key = crypto.randomUUID();
  try {
    const saved = sessionStorage.getItem(storageKey);
    if (saved && isExpenseRequestKey(saved)) key = saved;
    else sessionStorage.setItem(storageKey, key);
  } catch {
    // When storage is unavailable, the open form can still retry the same key.
  }
  return { owner, group, key, body, storageKey };
}

export function finishExpenseCreateAttempt(attempt: ExpenseCreateAttempt): void {
  try {
    if (sessionStorage.getItem(attempt.storageKey) === attempt.key) sessionStorage.removeItem(attempt.storageKey);
  } catch {
    // A denied or unavailable storage implementation should not block a receipt.
  }
}
