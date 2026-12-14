'use client';
import Link from 'next/link';
import { useEffect, useState, use } from 'react';

export default function InvitePage(props: { params: Promise<{ token: string }> }) {
  const params = use(props.params);
  const token = encodeURIComponent(params.token);
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const login = '/auth/login?redirect=' + encodeURIComponent('/invite/' + token);
  useEffect(() => {
    const controller = new AbortController();
    setName('');
    setError('');
    async function load() {
      const res = await fetch('/api/invites/' + token, { cache: 'no-store', signal: controller.signal });
      if (res.status === 401) return window.location.replace(login);
      const json = await res.json();
      if (!res.ok) throw Error(json.error);
      if (!controller.signal.aborted) setName(json.invite.divvy.name);
    }
    load().catch(e => { if (!controller.signal.aborted) setError(e.message || 'Falha ao carregar o convite.'); });
    return () => controller.abort();
  }, [token, login]);

  async function accept() {
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/invites/' + token + '/accept', { method: 'POST' });
      if (res.status === 401) return window.location.replace(login);
      const json = await res.json();
      if (!res.ok) throw Error(json.error);
      window.location.replace('/groups/' + encodeURIComponent(json.divvyId));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao confirmar o convite.');
      setBusy(false);
    }
  }

  return <main className="mx-auto max-w-lg space-y-5 p-6">
    <h1 className="text-2xl font-semibold">Convite para o grupo</h1>
    {error && <p role="alert">{error}</p>}
    {name ? <><p>{name}</p>
      <button className="rounded-lg bg-teal-700 px-4 py-2 text-white" disabled={busy} onClick={accept}>
        {busy ? 'Confirmando…' : 'Aceitar convite'}
      </button></> : !error && <p role="status">Consultando convite…</p>}
    <Link className="block underline" href="/dashboard">Meus grupos</Link>
  </main>;
}
