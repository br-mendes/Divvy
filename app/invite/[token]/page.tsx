'use client';
import Link from 'next/link';
import { useEffect, useState, useRef, use } from 'react';
import { acceptedInviteGroup, inviteLandingName } from '@/lib/inviteLanding';

type State =
  | {kind:'loading' | 'redirecting'}
  | {kind:'ready';name:string}
  | {kind:'error';message:string;retry:boolean};

const inaccessible = (status: number) => status === 400
  ? 'Link de convite inválido.' : 'Convite indisponível. Confira a validade e se entrou com o e-mail convidado.';

export default function InvitePage(props: { params: Promise<{ token: string }> }) {
  const { token } = use(props.params);
  return <InviteLanding key={token} token={encodeURIComponent(token)} />;
}

function InviteLanding({ token }: { token: string }) {
  const [state, setState] = useState<State>({kind:'loading'});
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const accepting = useRef<AbortController | null>(null);
  const login = '/auth/login?redirect=' + encodeURIComponent('/invite/' + token);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const res = await fetch('/api/invites/' + token, {cache:'no-store',signal:controller.signal});
        if (controller.signal.aborted) return;
        if (res.status === 401) { setState({kind:'redirecting'}); window.location.replace(login); return; }
        if ([400,403,404].includes(res.status)) { setState({kind:'error',message:inaccessible(res.status),retry:false}); return; }
        const name = inviteLandingName(await res.json().catch(() => null));
        if (controller.signal.aborted) return;
        if (!res.ok || !name) throw new Error();
        setState({kind:'ready',name});
      } catch {
        if (!controller.signal.aborted) setState({kind:'error',message:'Não foi possível consultar o convite.',retry:true});
      }
    }
    void load();
    return () => controller.abort();
  }, [token, login, attempt]);

  useEffect(() => () => { accepting.current?.abort(); }, []);

  async function accept() {
    if (state.kind !== 'ready' || accepting.current) return;
    const controller = new AbortController();
    accepting.current = controller;
    setBusy(true);
    try {
      const res = await fetch('/api/invites/' + token + '/accept', {method:'POST',signal:controller.signal});
      if (controller.signal.aborted) return;
      if (res.status === 401) { setState({kind:'redirecting'}); window.location.replace(login); return; }
      if ([400,403,404].includes(res.status)) { setState({kind:'error',message:inaccessible(res.status),retry:false}); return; }
      const group = acceptedInviteGroup(await res.json().catch(() => null));
      if (controller.signal.aborted) return;
      if (!res.ok || !group) throw new Error();
      setState({kind:'redirecting'});
      window.location.replace('/groups/' + encodeURIComponent(group));
    } catch {
      if (!controller.signal.aborted) setState({kind:'error',retry:false,
        message:'Não foi possível confirmar se você entrou no grupo. Confira Meus grupos antes de tentar novamente.'});
    } finally {
      if (!controller.signal.aborted) { accepting.current = null; setBusy(false); }
    }
  }

  return <main className="mx-auto max-w-lg space-y-5 p-6">
    <h1 className="text-2xl font-semibold">Convite para o grupo</h1>
    {state.kind === 'error' && <>
      <p role="alert">{state.message}</p>
      {state.retry && <button type="button" className="rounded border px-4 py-2" onClick={() => {
        setState({kind:'loading'});
        setAttempt(value => value + 1);
      }}>Tentar novamente</button>}
    </>}
    {state.kind === 'ready' && <>
      <p>{state.name}</p>
      <button type="button" className="rounded-lg bg-teal-700 px-4 py-2 text-white disabled:opacity-60" disabled={busy} onClick={accept}>
        {busy ? 'Confirmando…' : 'Aceitar convite'}
      </button>
    </>}
    {state.kind === 'loading' && <p role="status">Consultando convite…</p>}
    {state.kind === 'redirecting' && <p role="status">Redirecionando…</p>}
    <Link className="block underline" href="/dashboard">Meus grupos</Link>
  </main>;
}
