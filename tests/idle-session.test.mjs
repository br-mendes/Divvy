import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  CLOSED_ACTIVITY, IDLE_CLOSED_ACTIVITY, SESSION_IDLE_MS,
  sessionActivityKey, singleLogout, watchIdleSession,
} from '../lib/auth/idleSession.ts';

function fixture() {
  let now = 10_000;
  const callbacks = new Map();
  const storage = new Map();
  let index = 0;
  const tab = (key = 'shared') => {
    const reasons = [];
    const watch = watchIdleSession({
      now: () => now,
      read: () => storage.get(key) ?? null,
      write: value => storage.set(key, value),
      schedule: (check, delay) => {
        const id = ++index;
        callbacks.set(id, { check, at: now + delay });
        return () => callbacks.delete(id);
      },
      onExpire: reason => reasons.push(reason),
    });
    return { watch, reasons };
  };
  function jump(ms, runTimers = true) {
    now += ms;
    if (!runTimers) return;
    for (const [id, { check, at }] of [...callbacks]) {
      if (callbacks.has(id) && at <= now) {
        callbacks.delete(id);
        check();
      }
    }
  }
  return { storage, tab, jump, now: () => now };
}

test('a session ends at 15 minutes, not a millisecond earlier', () => {
  const f = fixture();
  const a = f.tab();
  f.jump(SESSION_IDLE_MS - 1);
  assert.deepEqual(a.reasons, []);
  f.jump(1);
  assert.deepEqual(a.reasons, ['idle']);
  a.watch.recordActivity();
  assert.deepEqual(a.reasons, ['idle']);
});

test('interaction in either tab extends the shared deadline', () => {
  const f = fixture();
  const a = f.tab();
  const b = f.tab();
  f.jump(SESSION_IDLE_MS - 1);
  b.watch.recordActivity();
  f.jump(1);
  assert.deepEqual(a.reasons, []);
  assert.deepEqual(b.reasons, []);
  f.jump(SESSION_IDLE_MS - 1);
  assert.deepEqual(a.reasons, ['idle']);
  assert.deepEqual(b.reasons, ['idle']);
});

test('reload or tab resume cannot restart an expired timer', () => {
  const f = fixture();
  const a = f.tab();
  f.jump(SESSION_IDLE_MS + 60_000, false);
  a.watch.recordActivity();
  assert.deepEqual(a.reasons, ['idle']);
  assert.deepEqual(f.tab().reasons, ['idle']);
  assert.deepEqual(f.tab('new-session').reasons, []);
});

test('checking a background or focused tab does not count as interaction', () => {
  const f = fixture();
  const a = f.tab();
  const initial = f.storage.get('shared');
  f.jump(SESSION_IDLE_MS - 10);
  a.watch.check();
  assert.equal(f.storage.get('shared'), initial);
  f.jump(10);
  assert.deepEqual(a.reasons, ['idle']);
});

test('closed sessions remain closed, preserving the manual and idle reasons', () => {
  const f = fixture();
  f.storage.set('manual-session', CLOSED_ACTIVITY);
  f.storage.set('idle-session', IDLE_CLOSED_ACTIVITY);
  assert.deepEqual(f.tab('manual-session').reasons, ['manual']);
  assert.deepEqual(f.tab('idle-session').reasons, ['idle']);
  assert.deepEqual(f.tab('another-session').reasons, []);
});

test('a malformed or future timestamp cannot postpone expiration', () => {
  const f = fixture();
  f.storage.set('shared', String(f.now() + 30 * SESSION_IDLE_MS));
  const a = f.tab();
  assert.equal(f.storage.get('shared'), String(f.now()));
  f.jump(SESSION_IDLE_MS);
  assert.deepEqual(a.reasons, ['idle']);
});

test('disconnecting a tab watcher cancels its pending expiration', () => {
  const f = fixture();
  const a = f.tab();
  a.watch.stop();
  f.jump(SESSION_IDLE_MS + 1);
  assert.deepEqual(a.reasons, []);
});

test('token renewal preserves the timer namespace for the same session only', () => {
  const token = (id, exp) => 'test.' + Buffer.from(JSON.stringify({ session_id: id, exp })).toString('base64url') + '.unverified-fixture';
  const a = '11111111-2222-3333-4444-555555555555';
  const b = '22222222-2222-3333-4444-555555555555';
  assert.equal(sessionActivityKey(token(a, 50), 'user'), sessionActivityKey(token(a, 100), 'user'));
  assert.notEqual(sessionActivityKey(token(a, 50), 'user'), sessionActivityKey(token(b, 50), 'user'));
  assert.notEqual(sessionActivityKey('invalid', 'user', 'first login'), sessionActivityKey('invalid', 'user', 'second login'));
});

test('manual and automatic logout share the same attempt and can retry after failure', async () => {
  let calls = 0;
  const logout = singleLogout(async () => {
    calls += 1;
    if (calls === 1) throw new Error('offline');
  });
  const request = logout();
  assert.equal(request, logout());
  await assert.rejects(request, /offline/);
  assert.equal(calls, 1);
  await logout();
  assert.equal(calls, 2);
});
