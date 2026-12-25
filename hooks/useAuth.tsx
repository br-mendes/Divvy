'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { AuthChangeEvent, Session, User } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { getURL, sanitizeNextPath } from '@/lib/getURL';
import { inviteSignupCallback } from '@/lib/legacyInvitePath';
import { CLOSED_ACTIVITY, IDLE_CLOSED_ACTIVITY, sessionActivityKey, singleLogout, watchIdleSession, type LogoutReason } from '@/lib/auth/idleSession';
import { showSessionLogout } from '@/lib/session-navigation';

interface AuthContextType {
  user: User | null;
  session: Session | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  signup: (email: string, password: string, fullName: string, nextPath?: string | null) => Promise<void>;
  signInWithGoogle: (nextPath?: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

async function upsertUserProfile(user: User) {
  const now = new Date().toISOString();
  const email = user.email || '';
  const fullName = user.user_metadata?.full_name || '';
  const displayName = fullName || (email ? email.split('@')[0] : 'Usuario');

  if (!email) return;
  const { error } = await supabase
    .from('userprofiles')
    .upsert(
      {
        id: user.id,
        email,
        fullname: fullName,
        displayname: displayName,
        createdat: now,
        updatedat: now,
      } as any,
      { onConflict: 'id', ignoreDuplicates: true }
    );
  if (error) throw new Error('Falha ao iniciar o perfil.');
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [idleState, setIdleState] = useState<{ phase: 'closing' | 'retry'; reason: LogoutReason } | null>(null);
  const key = session ? sessionActivityKey(session.access_token, session.user.id, session.user.last_sign_in_at) : null;
  const sessionKey = useRef<string | null>(null);
  const automaticLogout = useRef<LogoutReason | null>(null);
  const requestedLogout = useRef(false);
  const logoutOperation = useRef(singleLogout(async () => {
    requestedLogout.current = true;
    const currentKey = sessionKey.current;
    try {
      const { error } = await supabase.auth.signOut({ scope: 'local' });
      if (error) throw error;
      if (currentKey) {
        try { localStorage.setItem(currentKey, automaticLogout.current === 'idle' ? IDLE_CLOSED_ACTIVITY : CLOSED_ACTIVITY); } catch { /* storage is optional */ }
      }
      setSession(null);
      setUser(null);
      window.location.replace(automaticLogout.current === 'idle' ? '/auth/login?reason=inactivity' : '/auth/login');
    } finally {
      requestedLogout.current = false;
    }
  }));
  const logout = useCallback(() => logoutOperation.current(), []);
  const expire = useCallback((reason: LogoutReason) => {
    automaticLogout.current = reason;
    setIdleState({ phase: 'closing', reason });
    void logout().catch(() => setIdleState({ phase: 'retry', reason }));
  }, [logout]);

  useEffect(() => {
    let mounted = true;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event: AuthChangeEvent, nextSession: Session | null) => {
      if (!mounted) return;
      setSession(nextSession);
      setUser(nextSession?.user ?? null);
      setLoading(false);
      sessionKey.current = nextSession
        ? sessionActivityKey(nextSession.access_token, nextSession.user.id, nextSession.user.last_sign_in_at) : null;

      if (!nextSession && (event === 'SIGNED_OUT' || event === 'INITIAL_SESSION') &&
          !requestedLogout.current && showSessionLogout(window.location.pathname, true, false)) {
        window.location.replace('/auth/login');
      }

      if ((event === 'SIGNED_IN' || event === 'INITIAL_SESSION') && nextSession?.user) {
        const currentUser = nextSession.user;
        const profileSessionKey = sessionKey.current;
        setTimeout(() => {
          if (mounted && sessionKey.current === profileSessionKey) {
            void upsertUserProfile(currentUser).catch(() => console.warn('Perfil indisponível.'));
          }
        }, 0);
      }
    });
    return () => { mounted = false; subscription.unsubscribe(); };
  }, []);

  useEffect(() => {
    if (!key) return;
    const timer = watchIdleSession({
      now: Date.now,
      read: () => { try { return localStorage.getItem(key); } catch { return null; } },
      write: value => { try { localStorage.setItem(key, value); } catch { /* keep the active tab timer */ } },
      schedule: (fn, ms) => {
        const timeout = window.setTimeout(fn, ms);
        return () => window.clearTimeout(timeout);
      },
      onExpire: expire,
    });
    const onActivity = (event: Event) => {
      if (event.isTrusted && !requestedLogout.current && !automaticLogout.current) timer.recordActivity();
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === key || event.key === null) timer.check();
    };
    const events = ['pointerdown', 'keydown', 'wheel', 'touchmove'] as const;
    events.forEach(event => window.addEventListener(event, onActivity, { capture: true, passive: true }));
    window.addEventListener('storage', onStorage);
    window.addEventListener('focus', timer.check);
    window.addEventListener('pageshow', timer.check);
    window.addEventListener('online', timer.check);
    document.addEventListener('visibilitychange', timer.check);
    return () => {
      timer.stop();
      events.forEach(event => window.removeEventListener(event, onActivity, true));
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('focus', timer.check);
      window.removeEventListener('pageshow', timer.check);
      window.removeEventListener('online', timer.check);
      document.removeEventListener('visibilitychange', timer.check);
    };
  }, [key, expire]);

  const login = async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
  };

  const signup = async (email: string, password: string, fullName: string, nextPath?: string | null) => {
    const emailRedirectTo = inviteSignupCallback(nextPath, getURL());
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { full_name: fullName }, ...(emailRedirectTo ? {emailRedirectTo} : {}) },
    });
    if (error) throw error;

    if (data.session && data.user) {
      await upsertUserProfile(data.user);
    }
  };

  const signInWithGoogle = async (nextPath?: string) => {
    const nextSafe = sanitizeNextPath(nextPath);
    const redirectTo = `${getURL()}/auth/callback?next=${encodeURIComponent(nextSafe)}`;

    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      // Divvy uses the Supabase session, not Google APIs or Google refresh tokens.
      options: { redirectTo },
    });

    if (error) throw error;
  };

  return (
    <AuthContext.Provider value={{ user, session, loading, login, signup, signInWithGoogle, logout }}>
      {idleState ? (
        <main className="mx-auto max-w-lg space-y-4 p-8">
          <h1 className="text-xl font-semibold">
            {idleState.reason === 'idle' ? 'Sessão bloqueada por inatividade' : 'Encerrando a sessão do Divvy'}
          </h1>
          {idleState.phase === 'closing' ? (
            <p role="status">Encerrando a sessão…</p>
          ) : (
            <>
              <p role="alert">Não foi possível sair. Verifique a conexão e tente novamente.</p>
              <button type="button" className="rounded-md border px-4 py-2" onClick={() => expire(idleState.reason)}>Tentar sair novamente</button>
            </>
          )}
        </main>
      ) : children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth deve ser usado dentro de AuthProvider');
  return ctx;
}
