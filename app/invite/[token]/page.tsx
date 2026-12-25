'use client';
import Link from 'next/link';
import { useEffect, useState, useRef, use } from 'react';
import { acceptedInviteGroup, readInviteLanding } from '@/lib/inviteLanding';

type State =
  | {kind:'loading' | 'redirecting'}
  | {kind:'ready';name:string;group:string}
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
  const [review, setReview] = useState(false);
  const reviewHeading = useRef<HTMLHeadingElement>(null);
  const openReview = useRef<HTMLButtonElement>(null);
  const restoreReviewFocus = useRef(false);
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
        const receipt = readInviteLanding(await res.json().catch(() => null), token);
        if (controller.signal.aborted) return;
        if (res.status !== 200 || !receipt) throw new Error();
        setState({kind:'ready',...receipt});
      } catch {
        if (!controller.signal.aborted) setState({kind:'error',message:'Não foi possível consultar o convite.',retry:true});
      }
    }
    void load();
    return () => controller.abort();
  }, [token, login, attempt]);

  useEffect(() => () => { accepting.current?.abort(); }, []);

  useEffect(() => {
    if (review) reviewHeading.current?.focus();
    else if (restoreReviewFocus.current) {
      restoreReviewFocus.current = false;
      openReview.current?.focus();
    }
  }, [review]);

  async function accept() {
    if (!review || state.kind !== 'ready' || accepting.current) return;
    const controller = new AbortController();
    accepting.current = controller;
    setBusy(true);
    try {
      const res = await fetch('/api/invites/' + token + '/accept', {method:'POST',signal:controller.signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({divvyId:state.group})});
      if (controller.signal.aborted) return;
      if (res.status === 401) { setState({kind:'redirecting'}); window.location.replace(login); return; }
      if ([400,403,404].includes(res.status)) { setState({kind:'error',message:inaccessible(res.status),retry:false}); return; }
      if (res.status === 409) {
        setReview(false);
        setState({kind:'error',message:'O convite ou o grupo mudou. Consulte o convite antes de confirmar novamente.',retry:true});
        return;
      }
      const group = acceptedInviteGroup(await res.json().catch(() => null),token,state.group);
      if (controller.signal.aborted) return;
      if (res.status !== 200 || !group) throw new Error();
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
      <p className="break-words"><strong>{state.name}</strong></p>
      {review ? <section className="space-y-3 rounded border p-4">
        <h2 ref={reviewHeading} tabIndex={-1} className="font-semibold">Confirme o grupo antes de entrar</h2>
        <p className="break-words">Ao confirmar, sua conta entrará em <strong>{state.name}</strong>.</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="rounded border px-4 py-2" disabled={busy}
            onClick={() => { restoreReviewFocus.current = true; setReview(false); }}>Voltar</button>
          <button type="button" className="rounded-lg bg-teal-700 px-4 py-2 text-white disabled:opacity-60" disabled={busy} onClick={accept}>
            {busy ? 'Confirmando…' : 'Confirmar entrada'}
          </button>
        </div>
      </section> : <button ref={openReview} type="button" className="rounded-lg bg-teal-700 px-4 py-2 text-white" onClick={() => setReview(true)}>
        Revisar antes de aceitar
      </button>}
    </>}
    {state.kind === 'loading' && <p role="status">Consultando convite…</p>}
    {state.kind === 'redirecting' && <p role="status">Redirecionando…</p>}
    <Link className="block underline" href="/groups">Meus grupos</Link>
  </main>;
}
