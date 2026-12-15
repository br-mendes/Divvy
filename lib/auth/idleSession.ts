export const SESSION_IDLE_MS = 15 * 60 * 1000;
export const CLOSED_ACTIVITY = 'closed';
export const IDLE_CLOSED_ACTIVITY = 'idle-closed';
export type LogoutReason = 'manual' | 'idle';

export function sessionActivityKey(accessToken: string, userId: string, signedInAt?: string) {
  // Use the session id only to isolate timestamps across logins. Authorization
  // stays with Supabase; no access or refresh token is persisted by this timer.
  try {
    const payload = accessToken.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const { session_id } = JSON.parse(atob(payload));
    if (typeof session_id === 'string' && /^[0-9a-f-]{36}$/i.test(session_id)) {
      return 'divvy:idle:v1:' + session_id;
    }
  } catch {
    // Keep the timer working if an older session does not expose that claim.
  }
  return 'divvy:idle:v1:' + userId + ':' + (signedInAt ?? 'unknown');
}

export function singleLogout(run: () => Promise<void>) {
  let inFlight: Promise<void> | undefined;
  return () => inFlight ??= Promise.resolve().then(run).finally(() => { inFlight = undefined; });
}

type IdleClock = {
  now: () => number;
  read: () => string | null;
  write: (timestamp: string) => void;
  schedule: (check: () => void, delay: number) => () => void;
  onExpire: (reason: LogoutReason) => void;
};

export function watchIdleSession(clock: IdleClock) {
  let active = true;
  let cancel: (() => void) | undefined;
  let last: number | undefined;

  function check(activity = false) {
    if (!active) return;
    cancel?.();
    const now = clock.now();
    const stored = clock.read();
    const value = stored !== null ? Number(stored) : NaN;
    if (Number.isSafeInteger(value) && value >= 0 && value <= now) {
      last = Math.max(last ?? value, value);
    }
    if (last !== undefined && last > now) last = now;
    if (stored === CLOSED_ACTIVITY || stored === IDLE_CLOSED_ACTIVITY ||
        (last !== undefined && now - last >= SESSION_IDLE_MS)) {
      active = false;
      clock.onExpire(stored === CLOSED_ACTIVITY ? 'manual' : 'idle');
      return;
    }
    if (activity || last === undefined) {
      last = now;
      clock.write(String(now));
    }
    cancel = clock.schedule(() => check(), Math.max(1, SESSION_IDLE_MS - (now - last)));
  }

  check();
  return {
    check: () => check(),
    recordActivity: () => check(true),
    stop: () => { active = false; cancel?.(); },
  };
}
