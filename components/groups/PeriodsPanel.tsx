'use client';

import { useCollectionRead } from './useCollectionRead';
import { useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import { periodHistoryView, type PeriodHistoryOrder, type PeriodHistoryStatus } from '@/lib/periodHistory';
import { periodClosedAtLabel } from '@/lib/periodClosedAt';
import { createMutationGate } from '@/lib/mutationGate';
import { confirmsPeriodChange, displayPeriodDay, historicalPeriodRange, selectedClosingRange } from '@/lib/periodPanel';
import { useGroupPeriod } from './useGroupPeriod';
import { useSearchParams } from 'next/navigation';
import { periodDestination, periodOverlapsMonth, periodReviewMatches, type Review } from '@/lib/periodHistoryNavigation';

type Period = {
  id: string;
  period_from: string;
  period_to: string;
  status: 'closed' | 'open';
  closed_at: string;
  snapshot: any;
};

export function PeriodsPanel({ divvyId }: { divvyId: string }) {
  const searchParams = useSearchParams();
  const { setPeriod } = useGroupPeriod();
  const { state, reload } = useCollectionRead<Period>(
    `/api/groups/${divvyId}/periods`, 'periods', 'No periods table found.',
  );

  const selected = selectedClosingRange(new URLSearchParams(searchParams.toString()));
  const write = useRef(createMutationGate());
  const [busy, setBusy] = useState(false);
  const [historyStatus, setHistoryStatus] = useState<PeriodHistoryStatus>('all');
  const [historyOrder, setHistoryOrder] = useState<PeriodHistoryOrder>('recent');
  const rows = state.kind === 'ready' ? state.rows : [];
  const [month,setMonth]=useState('');
  const visible = periodHistoryView(rows, historyStatus, historyOrder).filter(row =>
    periodOverlapsMonth(historicalPeriodRange(row.period_from,row.period_to), month));
  const [review,setReview]=useState<Review|null>(null);
  const reviewId=useId();
  const heading=useRef<HTMLHeadingElement>(null);
  const trigger=useRef<HTMLButtonElement|null>(null);
  useEffect(()=>{ if (review) heading.current?.focus(); },[review]);
  const [feedback, setFeedback] = useState<{kind: 'status' | 'alert'; message: string} | null>(null);
  const actionsBlocked = state.kind !== 'ready' || busy;
  const canClose=!!selected && periodReviewMatches({action:'close',range:selected},selected,rows);
  const reviewMatches=!!review && periodReviewMatches(review,selected,rows);
  const endpoint='/api/groups/'+encodeURIComponent(divvyId)+'/periods';
  function beginReview(next:Review, source:HTMLButtonElement) {
    trigger.current=source;
    setFeedback(null);
    setReview(next);
  }

  async function changePeriod(path: string, expected: Parameters<typeof confirmsPeriodChange>[1], body?: object) {
    if (actionsBlocked) return;
    const finish = write.current.begin();
    if (!finish) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch(path, body ? {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      } : { method: 'POST' });
      const receipt = await res.json().catch(() => null);
      if (!res.ok || !confirmsPeriodChange(receipt, expected)) {
        setFeedback({kind: 'alert', message: res.status === 401 ? 'Entre novamente para alterar o período.'
          : res.status === 403 ? 'Apenas administradores podem alterar o período.'
          : 'Não foi possível confirmar a alteração. Confira o histórico antes de tentar novamente.'});
      } else {
        setReview(null);
        setFeedback({kind: 'status', message: expected.status === 'closed'
          ? 'Fechamento registrado. Confira o bloqueio das despesas no intervalo.'
          : 'Reabertura registrada. Confira a situação das despesas no intervalo.'});
      }
    } catch {
      setFeedback({kind: 'alert', message: 'Não foi possível confirmar a alteração. Confira o histórico antes de tentar novamente.'});
    } finally {
      reload();
      setBusy(false);
      finish();
    }
  }

  function confirmReview() {
    if (!review || !reviewMatches || actionsBlocked || write.current.busy) return;
    if (review.action==='close') void changePeriod(endpoint+'/close',{status:'closed',range:review.range},review.range);
    else void changePeriod(endpoint+'/'+encodeURIComponent(review.id)+'/reopen',{status:'open',id:review.id});
  }

  return (
    <div className="space-y-4">
      <div className="border rounded p-4 space-y-2">
        <div className="font-semibold">Fechar período</div>
        <p className="text-sm opacity-70">
          {selected
            ? `Período selecionado: ${displayPeriodDay(selected.from)} a ${displayPeriodDay(selected.to)}.`
            : 'Escolha datas válidas no seletor De/Até, com início igual ou anterior ao fim.'}
        </p>
        <button className="border rounded px-4 py-2" type="button" onClick={event=>{if(selected) beginReview({action:'close',range:selected}, event.currentTarget);}} disabled={actionsBlocked || !canClose || !!review}>
          Fechar período atual
        </button>
        {selected && state.kind==='ready' && !canClose && <p className="text-sm">Já existe um período fechado com essas mesmas datas.</p>}
      </div>

      {review && <section className="space-y-2 rounded border border-amber-400 p-4" aria-labelledby={reviewId}>
        <h3 id={reviewId} ref={heading} tabIndex={-1} className="font-semibold">{review.action==='close'?'Revisar fechamento do período':'Revisar reabertura do período'}</h3>
        <p className="text-sm">{displayPeriodDay(review.range.from)} a {displayPeriodDay(review.range.to)}.</p>
        <p className="text-sm">Esta ação não conclui o grupo. Depois de confirmar, confira a situação das despesas nesse intervalo.</p>
        {!reviewMatches && state.kind==='ready' && <p role="alert" className="text-sm">Os dados mudaram. Cancele a revisão e confira o intervalo antes de continuar.</p>}
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={busy} className="rounded border px-3 py-2" onClick={()=>{
            setReview(null);
            requestAnimationFrame(()=>trigger.current?.focus());
          }}>Cancelar revisão</button>
          <button type="button" disabled={actionsBlocked||!reviewMatches} className="rounded border px-3 py-2 disabled:opacity-50" onClick={confirmReview}>
            {review.action==='close'?'Confirmar fechamento':'Confirmar reabertura'}
          </button>
        </div>
      </section>}
      {busy && <p role="status" className="text-sm">Registrando alteração…</p>}
      {feedback && <p role={feedback.kind} className={feedback.kind === 'alert' ? 'text-sm text-red-700' : 'text-sm'}>{feedback.message}</p>}

      <div className="border rounded p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="font-semibold">Histórico de períodos</div>
          <button className="border rounded px-3 py-1" type="button" onClick={reload} disabled={busy || state.kind === 'loading'}>
            Recarregar
          </button>
        </div>

        {state.kind === 'ready' && rows.length > 0 && <div className="space-y-1">
          <label className="block max-w-xs text-sm font-medium">Status no histórico
            <select className="mt-1 block w-full rounded border px-3 py-2" value={historyStatus}
              onChange={event => setHistoryStatus(event.target.value as PeriodHistoryStatus)}>
              <option value="all">Todos</option><option value="closed">Fechados</option><option value="open">Abertos</option>
            </select>
          </label>
          <label className="block max-w-xs text-sm font-medium">
            Mês que o período abrange
            <input type="month" className="mt-1 block w-full rounded border px-3 py-2" value={month} onChange={event=>setMonth(event.currentTarget.value)} />
          </label>
          <label className="block max-w-xs text-sm font-medium">Ordenar períodos
            <select className="mt-1 block w-full rounded border px-3 py-2" value={historyOrder}
              onChange={event=>setHistoryOrder(event.currentTarget.value as PeriodHistoryOrder)}>
              <option value="recent">Início mais recente</option><option value="oldest">Início mais antigo</option>
            </select>
          </label>
          {month && <button type="button" className="text-sm underline" onClick={()=>setMonth('')}>Limpar mês</button>}
          <p role="status" className="text-sm">{visible.length} de {rows.length} períodos exibidos.</p>
        </div>}
        {state.kind === 'loading' ? (
          <div role="status">Carregando períodos…</div>
        ) : state.kind === 'error' || state.kind === 'forbidden' ? (
          <div role="alert">Não foi possível carregar os períodos. Clique em Recarregar.</div>
        ) : state.kind === 'unavailable' ? (
          <div role="status">O histórico de períodos não está disponível neste ambiente.</div>
        ) : state.rows.length === 0 ? (
          <div className="opacity-70">Nenhum período registrado.</div>
        ) : (
          visible.length === 0 ? <div className="space-x-2">
            <p>Nenhum período corresponde aos filtros.</p>
            <button type="button" className="underline" onClick={() => {setHistoryStatus('all');setMonth('');}}>Mostrar todos</button>
          </div> : <div className="space-y-2">
            {visible.map((p) => {
              const range = historicalPeriodRange(p.period_from, p.period_to);
              const applied = !!range && range.from === selected?.from && range.to === selected?.to;
              const closedAt = p.status === 'closed' ? periodClosedAtLabel(p.closed_at) : null;
              return (
              <div
                key={p.id}
                className="border rounded p-3 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="font-medium truncate">
                    {displayPeriodDay(p.period_from)} a {displayPeriodDay(p.period_to)}
                  </div>
                  <div className="text-xs opacity-70">
                    Status: <b>{p.status === 'closed' ? 'Fechado' : 'Aberto'}</b>
                  </div>
                  {closedAt && <p className="text-xs text-gray-600">Fechado em <time dateTime={p.closed_at}>{closedAt}</time> (Brasília)</p>}
                </div>

                <div className="flex flex-wrap gap-2">
                  {range && <button className="border rounded px-3 py-1 disabled:opacity-50" type="button" disabled={busy || applied}
                    aria-label={applied ? undefined : 'Usar intervalo de '+displayPeriodDay(range.from)+' a '+displayPeriodDay(range.to)}
                    onClick={() => setPeriod(range.from, range.to)}>{applied ? 'Intervalo aplicado' : 'Usar intervalo'}</button>}
                  {range && <>
                    <Link className="px-2 py-1 underline" href={periodDestination(divvyId,range,'expenses')}>Ver despesas</Link>
                    <Link className="px-2 py-1 underline" href={periodDestination(divvyId,range,'balances')}>Ver saldos</Link>
                  </>}
                  {range && p.status === 'closed' && <button className="border rounded px-3 py-1 disabled:opacity-50" type="button" disabled={actionsBlocked || !!review}
                    onClick={event=>beginReview({action:'reopen',range,id:p.id},event.currentTarget)}>Reabrir</button>}
                </div>
              </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
