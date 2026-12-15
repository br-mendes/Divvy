'use client';

import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { useRef, useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { createMutationGate } from '@/lib/mutationGate';
import { showSessionLogout } from '@/lib/session-navigation';

export function SessionLogout() {
  const pathname = usePathname();
  const { user, loading, logout } = useAuth();
  if (!user || !showSessionLogout(pathname, true, loading)) return null;

  return <SessionLogoutControl key={user.id} logout={logout} profileOpen={pathname === '/profile'} />;
}

function SessionLogoutControl({ logout, profileOpen }: { logout: () => Promise<void>; profileOpen: boolean }) {
  const gate = useRef(createMutationGate());
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);

  async function leaveSession() {
    const release = gate.current.begin();
    if (!release) return;
    setError(false);
    setPending(true);
    try {
      await logout();
    } catch {
      release();
      setPending(false);
      setError(true);
    }
  }

  return (
    <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-end gap-x-3 gap-y-1 px-4 pt-3 sm:px-6">
      {!profileOpen && <Link href="/profile" className="rounded-md px-3 py-2 text-sm underline focus-visible:outline">Perfil</Link>}
      {error && <p role="alert"  className="text-sm text-red-700">Não foi possível sair. Tente novamente.</p>}
      <button
        type="button"
        onClick={() => void leaveSession()}
        disabled={pending}
        aria-busy={pending}
        className="rounded-md border border-gray-400 bg-white px-4 py-2 text-sm font-medium text-gray-900 hover:bg-gray-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-60"
      >
        {pending ? 'Saindo…' : 'Sair'}
      </button>
    </div>
  );
}
