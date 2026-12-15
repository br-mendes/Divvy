'use client';

import { useEffect, useId, useReducer, useRef, useState } from 'react';
import Link from 'next/link';
import { periodHistoryView, type PeriodHistoryOrder, type PeriodHistoryStatus } from '@/lib/periodHistory';
import { periodClosedAtLabel } from '@/lib/periodClosedAt';
import { overlappingClosedPeriods, periodObservedAfterUncertainWrite } from '@/lib/periodHistoryRecovery';
import { createMutationGate } from '@/lib/mutationGate';
import { confirmsPeriodChange, displayPeriodDay, historicalPeriodRange, selectedClosingRange } from '@/lib/periodPanel';
import { periodHistoryHttpFailure, verifiedPeriodHistory, type PeriodHistoryRead } from '@/lib/periodHistoryRead';
import { useGroupPeriod } from './useGroupPeriod';
import { useSearchParams } from 'next/navigation';
import { monthOfSelectedPeriod, periodDestination, periodOverlapsMonth, periodReviewMatches, type Review } from '@/lib/periodHistoryNavigation';

export function PeriodsPanel({ divvyId }: { divvyId: string }) {
  const searchParams = useSearchParams();
  const { setPeriod } = useGroupPeriod();
  const endpoint='/api/groups/'+encodeURIComponent(divvyId)+'/periods';
  const [revision, reload] = useReducer((n:number)=>n+1,0);
  const [result,setResult] = useState<{group:string; revision:number; read:PeriodHistoryRead}>();
  const state: PeriodHistoryRead = result?.group === divvyId && result.revision === revision
    ? result.read : {kind:'loading'};
  useEffect(()=>{
    const controller=new AbortController();
    const store=(read:PeriodHistoryRead)=>{if (!controller.signal.aborted) setResult({group:divvyId,revision,read});};
    void fetch(endpoint,{cache:'no-store',signal:controller.signal}).then(async response=>{
      if (!response.ok) { store(periodHistoryHttpFailure(response.status)); return; }
      store(verifiedPeriodHistory(await response.json().catch(()=>null), divvyId));
    }).catch(()=>store({kind:'error'}));
    return ()=>controller.abort();
  },[divvyId,endpoint,revision]);

  const selected = selectedClosingRange(new URLSearchParams(searchParams.toString()));
  const write = useRef(createMutationGate());
  const [busy, setBusy] = useState(false);
  const [historyStatus, setHistoryStatus] = useState<PeriodHistoryStatus>('all');
  const [historyOrder, setHistoryOrder] = useState<PeriodHistoryOrder>('recent');
  const rows = state.kind === 'ready' ? state.rows : [];
  const [month,setMonth]=useState('');
  const selectedMonth = monthOfSelectedPeriod(selected);
  const hasHistoryFilters = historyStatus !== 'all' || !!month;
  const visible = periodHistoryView(rows, historyStatus, historyOrder).filter(row =>
    periodOverlapsMonth(historicalPeriodRange(row.period_from,row.period_to), month));
  const [review,setReview]=useState<Review|null>(null);
  const reviewId=useId();
  const heading=useRef<HTMLHeadingElement>(null);
  const trigger=useRef<HTMLButtonElement|null>(null);
  useEffect(()=>{ if (review) heading.current?.focus(); },[review]);
  const [feedback, setFeedback] = useState<{kind: 'status' | 'alert'; message: string} | null>(null);
  const [uncertain, setUncertain] = useState<Review|null>(null);
  const recoveryHeading = useRef<HTMLHeadingElement>(null);
  const recoveryId = useId();
  useEffect(() => { if (uncertain) recoveryHeading.current?.focus(); }, [uncertain]);
  const observed = uncertain && state.kind === 'ready'
    ? periodObservedAfterUncertainWrite(uncertain, rows, historicalPeriodRange) : null;
  const actionsBlocked = state.kind !== 'ready' || busy || !!uncertain;
  const canClose=!!selected && periodReviewMatches({action:'close',range:selected},selected,rows);
  const reviewMatches=!!review && periodReviewMatches(review,selected,rows);
  const overlaps = review
    ? periodHistoryView(overlappingClosedPeriods(review.range, rows, historicalPeriodRange,
      review.action === 'reopen' ? review.id : undefined), 'closed') : [];
  const readRestricted = state.kind==='session'||state.kind==='forbidden'||state.kind==='unavailable';
  function beginReview(next:Review, source:HTMLButtonElement) {
    trigger.current=source;
    setFeedback(null);
    setReview(next);
  }

  function cancelReview() {
    if (busy || write.current.busy) return;
    setReview(null);
    requestAnimationFrame(() => trigger.current?.focus());
  }

  function clearHistoryFilters() {
    setHistoryStatus('all');
    setMonth('');
  }

  function requireReadOnlyCheck(attempt: Review) {
    setReview(null);
    setUncertain(attempt);
    setFeedback(null);
  }

  async function changePeriod(attempt: Review, path: string, expected: Parameters<typeof confirmsPeriodChange>[1], body?: object) {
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
      if (res.status === 401 || res.status === 403) {
        setReview(null);
        setFeedback({kind: 'alert', message: res.status === 401 ? 'Entre novamente para alterar o período.'
          : 'Apenas administradores podem alterar o período.'});
      } else if (!res.ok || !confirmsPeriodChange(receipt, expected)) {
        requireReadOnlyCheck(attempt);
      } else {
        setReview(null);
        setFeedback({kind: 'status', message: expected.status === 'closed'
          ? 'Fechamento registrado. Confira o bloqueio das despesas no intervalo.'
          : 'Reabertura registrada. Confira a situação das despesas no intervalo.'});
      }
    } catch {
      requireReadOnlyCheck(attempt);
    } finally {
      reload();
      setBusy(false);
      finish();
    }
  }

  function confirmReview() {
    if (!review || !reviewMatches || actionsBlocked || write.current.busy) return;
    if (review.action==='close') void changePeriod(review,endpoint+'/close',{status:'closed',range:review.range},review.range);
    else void changePeriod(review,endpoint+'/'+encodeURIComponent(review.id)+'/reopen',{status:'open',id:review.id,range:review.range});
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

      {review && !readRestricted && <section className="space-y-2 rounded border border-amber-400 p-4" aria-labelledby={reviewId}
        onKeyDown={event => {
          if (event.key !== 'Escape' || busy || write.current.busy) return;
          event.preventDefault();
          cancelReview();
        }}>
        <h3 id={reviewId} ref={heading} tabIndex={-1} className="font-semibold">{review.action==='close'?'Revisar fechamento do período':'Revisar reabertura do período'}</h3>
        <p className="text-sm">{displayPeriodDay(review.range.from)} a {displayPeriodDay(review.range.to)}.</p>
        <p className="text-sm">Esta ação não conclui o grupo. Depois de confirmar, confira a situação das despesas nesse intervalo.</p>
        {overlaps.length > 0 && <div className="space-y-1 text-sm">
          <p>{review.action === 'reopen'
            ? 'As despesas cobertas pelos outros períodos fechados abaixo continuam bloqueadas:'
            : 'O intervalo selecionado se sobrepõe aos períodos já fechados abaixo:'}</p>
          <ul className="list-disc pl-5">
            {overlaps.map(row => <li key={row.id}>{displayPeriodDay(row.period_from)} a {displayPeriodDay(row.period_to)}</li>)}
          </ul>
        </div>}
        {review.action === 'reopen' && <p className="text-sm">Bloqueios manuais ou antigos de origem não confirmada também podem permanecer.</p>}
        {!reviewMatches && state.kind==='ready' && <p role="alert" className="text-sm">Os dados mudaram. Cancele a revisão e confira o intervalo antes de continuar.</p>}
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={busy} className="rounded border px-3 py-2" onClick={cancelReview}>Cancelar revisão</button>
          <button type="button" disabled={actionsBlocked||!reviewMatches} className="rounded border px-3 py-2 disabled:opacity-50" onClick={confirmReview}>
            {review.action==='close'?'Confirmar fechamento':'Confirmar reabertura'}
          </button>
        </div>
      </section>}
      {busy && <p role="status" className="text-sm">Registrando alteração…</p>}
      {uncertain && !readRestricted && <section className="space-y-2 rounded border border-amber-400 p-4" aria-labelledby={recoveryId}>
        <h3 id={recoveryId} tabIndex={-1} ref={recoveryHeading} className="font-semibold">Confira o período antes de tentar de novo</h3>
        <p className="text-sm">O envio para {uncertain.action === 'close' ? 'fechar' : 'reabrir'} o período de {displayPeriodDay(uncertain.range.from)} a {displayPeriodDay(uncertain.range.to)} não foi confirmado. Consultar o histórico não repete a alteração.</p>
        <p role="status" className="text-sm">{observed === 'closed' ? 'O histórico atualizado mostra o período como fechado.'
          : observed === 'open' ? 'O histórico atualizado mostra o período como aberto.'
          : observed === 'missing' ? 'O intervalo não foi encontrado no histórico atualizado.'
          : observed === 'unclear' ? 'Os registros retornados não permitem identificar um único estado para o período.'
          : state.kind === 'loading' ? 'Consultando o histórico…' : 'Ainda não foi possível consultar o histórico.'}</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="rounded border px-3 py-2 disabled:opacity-50" disabled={state.kind === 'loading' || busy}
            onClick={reload}>Consultar histórico novamente</button>
          <button type="button" className="rounded border px-3 py-2 disabled:opacity-50"
            disabled={!observed || observed === 'unclear' || busy}
            onClick={() => { setUncertain(null); setFeedback({kind:'status', message:'Histórico conferido. Nenhuma alteração foi reenviada.'}); }}>Já conferi o histórico</button>
        </div>
      </section>}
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
          <div className="flex flex-wrap gap-3">
            {selectedMonth && <button type="button" className="text-sm underline disabled:opacity-50"
              disabled={selectedMonth === month} onClick={() => setMonth(selectedMonth)}>Filtrar pelo mês selecionado</button>}
            {hasHistoryFilters && <button type="button" className="text-sm underline" onClick={clearHistoryFilters}>Limpar filtros</button>}
          </div>
          <p role="status" className="text-sm">{visible.length} de {rows.length} períodos exibidos.</p>
        </div>}
        {state.kind === 'loading' ? (
          <div role="status">Carregando períodos…</div>
        ) : state.kind === 'session' ? (
          <div role="alert" className="space-y-2">
            <p>Entre novamente para consultar os períodos. Depois, volte a esta guia e clique em Recarregar.</p>
            <Link href="/auth/login" target="_blank" rel="noopener" className="underline">Abrir login em outra guia</Link>
          </div>
        ) : state.kind === 'forbidden' ? (
          <div role="alert">A conta atual não tem acesso aos períodos deste grupo. Confira a conta ou a participação no grupo.</div>
        ) : state.kind === 'invalid' ? (
          <div role="alert">O histórico veio incompleto ou não pôde ser conferido. Recarregue antes de fechar ou reabrir um período.</div>
        ) : state.kind === 'error' ? (
          <div role="alert">Não foi possível carregar os períodos. Clique em Recarregar.</div>
        ) : state.kind === 'unavailable' ? (
          <div role="status">O histórico de períodos não está disponível para este grupo.</div>
        ) : state.kind !== 'ready' ? null : state.rows.length === 0 ? (
          <div className="opacity-70">Nenhum período registrado.</div>
        ) : (
          visible.length === 0 ? <p>Nenhum período corresponde aos filtros.</p> : <div className="space-y-2">
            {visible.map((p) => {
              const range = historicalPeriodRange(p.period_from, p.period_to);
              const applied = !!range && range.from === selected?.from && range.to === selected?.to;
              const closedAt = p.status === 'closed' ? periodClosedAtLabel(p.closed_at) : null;
              const reopenedAt = p.status === 'open' ? periodClosedAtLabel(p.reopened_at) : null;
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
                  {closedAt && p.closed_at && <p className="text-xs text-gray-600">Fechado em <time dateTime={p.closed_at}>{closedAt}</time> (Brasília)</p>}
                  {p.status === 'open' && <p className="text-xs text-gray-600">{reopenedAt && p.reopened_at
                    ? <>Reaberto em <time dateTime={p.reopened_at}>{reopenedAt}</time> (Brasília)</>
                    : 'Sem data de reabertura registrada.'}</p>}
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
