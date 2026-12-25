'use client';

import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { readDepartureReceipt, readDepartureStatus } from '@/lib/groupDeparture';

type State = 'idle' | 'checking' | 'eligible' | 'blocked' | 'unavailable' | 'submitting' | 'uncertain';

export function GroupDeparture({ divvyId, userId, member, onLeft }: {
  divvyId: string; userId: string; member: boolean; onLeft: () => void;
}) {
  const [state, setState] = useState<State>('idle');
  const [reason, setReason] = useState<string>();
  const gate = useRef(false);
  const uncertain = useRef(false);
  const mounted = useRef(true);
  const dialog = useRef<HTMLDialogElement>(null);
  const reviewButton = useRef<HTMLButtonElement>(null);
  const status = useRef<HTMLParagraphElement>(null);
  const label = useId();
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  const scope = { divvyId, userId };

  async function check() {
    if (!member || gate.current) return;
    gate.current = true;
    setState('checking');
    try {
      const response = await fetch('/api/groups/leave?' + new URLSearchParams({ divvyId }),
        { method: 'GET', cache: 'no-store', signal: AbortSignal.timeout(15000) });
      const result = await readDepartureStatus(response, scope);
      if (!mounted.current) return;
      if (result?.state === 'left') { onLeft(); return; }
      if (result) {
        uncertain.current = false;
        setReason(result.reason);
        setState(result.state);
      } else {
        setState(uncertain.current ? 'uncertain' : 'unavailable');
      }
    } catch {
      if (mounted.current) setState(uncertain.current ? 'uncertain' : 'unavailable');
    } finally {
      gate.current = false;
    }
  }

  async function confirmDeparture(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!member || state !== 'eligible' || gate.current) return;
    gate.current = true;
    setState('submitting');
    try {
      const response = await fetch('/api/groups/leave', {
        method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(20000), headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ divvyId }),
      });
      const confirmed = await readDepartureReceipt(response, scope);
      if (!mounted.current) return;
      if (confirmed) { onLeft(); return; }
    } catch {
      // The server may have committed even if the response was lost.
    } finally {
      gate.current = false;
    }
    if (mounted.current) {
      uncertain.current = true;
      setState('uncertain');
      dialog.current?.close();
      status.current?.focus();
    }
  }

  if (!member) return <section className="rounded border p-4 space-y-2">
    <h2 className="font-semibold">Sair do grupo</h2>
    <p className="text-sm">A saída está disponível apenas para integrantes que não sejam responsáveis pelo grupo.</p>
  </section>;

  return <section className="rounded border p-4 space-y-3" aria-labelledby={label} aria-busy={state === 'checking' || state === 'submitting'}>
    <h2 className="font-semibold" id={label}>Sair do grupo</h2>
    <p className="text-sm">Para sair, você precisa estar com saldo zerado e sem pendências financeiras. Registros anteriores serão preservados, mas você perderá o acesso ao grupo e ao histórico dele.</p>
    <p ref={status} tabIndex={-1} role={state === 'uncertain' || state === 'blocked' || state === 'unavailable' ? 'alert' : 'status'} className="text-sm">
      {state === 'checking' && 'Conferindo sua situação…'}
      {state === 'eligible' && 'Você pode revisar a saída. A situação será conferida novamente antes da confirmação.'}
      {state === 'blocked' && (reason === 'owner'
        ? 'O responsável pelo grupo não pode sair por esta opção.'
        : reason === 'financial' ? 'Sua saída não foi liberada: ainda há saldo ou pendências financeiras. Resolva as pendências e verifique novamente.'
        : 'A saída não está disponível. Verifique a situação novamente.')}
      {state === 'unavailable' && 'Não foi possível conferir sua situação. Nenhum pedido de saída foi enviado.'}
      {state === 'submitting' && 'Confirmando sua saída…'}
      {state === 'uncertain' && 'Não foi possível confirmar a saída. Confira a situação antes de fazer um novo pedido. A conferência não envia outro pedido de saída.'}
    </p>
    <div className="flex flex-wrap gap-2">
      <button type="button"
        className="rounded border px-3 py-2 disabled:opacity-50" disabled={state === 'checking' || state === 'submitting'}
        onClick={() => void check()}>{state === 'uncertain' ? 'Conferir situação da saída' : 'Verificar se posso sair'}</button>
      {state === 'eligible' && <button ref={reviewButton} type="button" className="rounded border border-red-700 px-3 py-2 text-red-700"
        onClick={() => dialog.current?.showModal()}>Revisar saída</button>}
    </div>
    <dialog ref={dialog} className="m-auto w-[min(92%,28rem)] rounded-lg border bg-white p-5 text-gray-900 backdrop:bg-black/50"
      aria-labelledby={label + '-title'} aria-describedby={label + '-help'}
      onCancel={event => { if (gate.current) event.preventDefault(); }}
      onClose={() => { if (!uncertain.current) reviewButton.current?.focus(); }}>
      <form className="space-y-3" onSubmit={event => void confirmDeparture(event)}>
        <h3 className="font-semibold" id={label + '-title'}>Confirmar saída do grupo</h3>
        <p className="text-sm" id={label + '-help'}>Você perderá o acesso ao grupo e será encaminhado para a lista de grupos. Despesas, acertos e demais registros anteriores serão mantidos.</p>
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" autoFocus className="rounded border px-3 py-2"
            disabled={state === 'submitting'} onClick={() => dialog.current?.close()}>Voltar sem sair</button>
          <button type="submit" className="rounded bg-red-700 px-3 py-2 text-white disabled:opacity-60"
            disabled={state !== 'eligible'}>{state === 'submitting' ? 'Confirmando…' : 'Confirmar saída'}</button>
        </div>
      </form>
    </dialog>
  </section>;
}
