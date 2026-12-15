'use client';

import Link from 'next/link';
import { useEffect, useId, useRef, useState } from 'react';
import { settlementMoney } from '@/lib/settlement';
import { compareExpenseSplitTotal, expenseSplitPresentation, savedViewerShare, validExpenseSplits, type ExpenseSplit, type SplitOrder } from '@/lib/expenseSplitDetails';
import { displayedSplitPercentage, matchingSplitShares, renderedSplitCopy, shownSplitSubtotal } from '@/lib/expenseSplitDisplayOptions';
import { useCollectionRead } from './useCollectionRead';

type ExpenseSplitDetailsProps = {
  groupId: string;
  expenseId: string;
  expectedCents: number | null;
  names: ReadonlyMap<string, string>;
  viewerId?: string;
  loginHref: string;
};

export function ExpenseSplitDetails(props: ExpenseSplitDetailsProps) {
  return <ScopedExpenseSplitDetails key={JSON.stringify([props.groupId, props.expenseId])} {...props} />;
}

function ScopedExpenseSplitDetails({ groupId, expenseId, expectedCents, names, viewerId, loginHref }: ExpenseSplitDetailsProps) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [order, setOrder] = useState<SplitOrder>('saved');
  const [search, setSearch] = useState('');
  const [showPercentages, setShowPercentages] = useState(true);
  const [copyState, setCopyState] = useState<{ kind: 'busy' | 'success' | 'error'; text: string } | null>(null);
  const fallbackInput = useRef<HTMLTextAreaElement>(null);
  const splitSearchInput = useRef<HTMLInputElement>(null);
  const copyPending = useRef(false);
  const viewRevision = useRef(0);
  function invalidateCopy() {
    viewRevision.current++;
    if (!copyPending.current) setCopyState(null);
  }
  const group = encodeURIComponent(groupId), expense = encodeURIComponent(expenseId);
  const { state, reload } = useCollectionRead<ExpenseSplit>(
    open ? `/api/groups/${group}/expenses/${expense}/splits` : null,
    'splits', undefined, { divvyId: groupId, expenseId, reportSignedOut: true },
  );
  const rows = state.kind === 'ready' ? validExpenseSplits(state.rows) : null;
  const { entries, total } = expenseSplitPresentation(rows ?? [], names, order);
  const ownShare = savedViewerShare(entries, viewerId);
  const visibleEntries = matchingSplitShares(entries, search);
  const shownSubtotal = shownSplitSubtotal(visibleEntries, entries.length);
  const comparison = compareExpenseSplitTotal(total, expectedCents);
  const copyText = renderedSplitCopy(visibleEntries, showPercentages, settlementMoney);
  const copyFeedback = copyState?.text === copyText ? copyState.kind : null;
  useEffect(() => {
    if (copyFeedback === 'error') {
      fallbackInput.current?.focus();
      fallbackInput.current?.select();
    }
  }, [copyFeedback]);
  async function copyVisible() {
    if (!visibleEntries.length || copyPending.current) return;
    const revision = viewRevision.current;
    copyPending.current = true;
    setCopyState({ kind: 'busy', text: copyText });
    let result: 'success' | 'error';
    try {
      await navigator.clipboard.writeText(copyText);
      result = 'success';
    } catch {
      result = 'error';
    }
    copyPending.current = false;
    setCopyState(revision === viewRevision.current ? { kind: result, text: copyText } : null);
  }
  return (
    <div className="mt-3 border-t pt-2">
      <button type="button" className="text-sm underline" aria-expanded={open} aria-controls={id} onClick={() => {
        setOpen(!open);
        invalidateCopy();
      }}>
        {open ? 'Ocultar rateio' : 'Ver rateio'}
      </button>
      <div id={id} hidden={!open} className="mt-2 space-y-2 text-sm">
        {open && (state.kind === 'loading' ? <p role="status">Carregando o rateio…</p> : state.kind === 'signed-out' ? (
          <p role="alert">Sua sessão terminou. <Link className="underline" href={loginHref}>Entrar novamente para ver o rateio</Link>.</p>
        ) : state.kind === 'forbidden' ? (
          <p role="alert">Você não tem acesso ao rateio desta despesa.</p>
        ) : !rows ? (
          <p role="alert">Não foi possível consultar o rateio desta despesa.</p>
        ) : rows.length === 0 ? <p>Não há rateio registrado para esta despesa.</p> : (
          <>
            {entries.length > 1 && <label htmlFor={id + '-order'} className="flex flex-wrap items-center gap-2">
              Ordenar participantes do rateio
            </label>}
            {entries.length > 1 && <select id={id + '-order'} className="rounded border px-2 py-1" value={order}
              onChange={event => {
                const value = event.currentTarget.value;
                if (value === 'saved' || value === 'amount' || value === 'name' || value === 'lowest') {
                  setOrder(value);
                  invalidateCopy();
                }
              }}>
              <option value="saved">Ordem do registro</option>
              <option value="amount">Maior valor</option>
              <option value="lowest">Menor valor</option>
              <option value="name">Nome (A–Z)</option>
            </select>}
            {(entries.length > 1 || !!search) && <div className="space-y-1">
              <label htmlFor={id + '-search'}>Buscar participante no rateio</label>
              <div className="flex flex-wrap items-center gap-2">
                <input id={id + '-search'} ref={splitSearchInput} type="search" value={search}
                  aria-describedby={id + '-results'}
                  className="min-w-0 rounded border px-2 py-1"
                  onChange={event => {
                    setSearch(event.currentTarget.value);
                    invalidateCopy();
                  }} />
                {search && <button type="button" className="rounded border px-2 py-1" onClick={() => {
                  setSearch('');
                  invalidateCopy();
                  splitSearchInput.current?.focus();
                }}>Limpar busca do rateio</button>}
              </div>
              <p id={id + '-results'} role="status" className="text-gray-600">
                {visibleEntries.length} de {entries.length} participantes exibidos. A busca não muda o total.
              </p>
            </div>}
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={showPercentages} onChange={event => {
                setShowPercentages(event.currentTarget.checked);
                invalidateCopy();
              }} />
              Mostrar percentuais do rateio
            </label>
            {showPercentages && <p className="text-gray-600">Os percentuais são aproximados e representam a participação no total do rateio.</p>}
            {viewerId && <p className="rounded border p-2">
              {ownShare ? <><strong>Sua parcela registrada:</strong> {settlementMoney(ownShare.amount_cents)}</>
                : 'Você não tem uma parcela registrada nesta despesa.'}
            </p>}
            {!visibleEntries.length && <p>Nenhum participante corresponde à busca.</p>}
            <dl className="space-y-1">
              {visibleEntries.map(row => (
                <div key={row.userid} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
                  <dt className="min-w-0 break-all">{row.label}</dt>
                  <dd className="tabular-nums">
                    {settlementMoney(row.amount_cents)} {showPercentages && <span className="text-gray-600">· {displayedSplitPercentage(row.percentageHundredths, row.amount_cents)}</span>}
                  </dd>
                </div>
              ))}
              {shownSubtotal !== null && <div className="flex justify-between gap-4 border-t pt-1">
                <dt>Subtotal dos participantes exibidos</dt>
                <dd className="tabular-nums">{settlementMoney(shownSubtotal)}</dd>
              </div>}
              <div className="flex justify-between gap-4 border-t pt-1 font-medium">
                <dt>Total do rateio</dt><dd className="tabular-nums">{settlementMoney(total)}</dd>
              </div>
              {expectedCents !== null && comparison.kind !== 'unknown' && <div className="flex justify-between gap-4">
                <dt>Valor da despesa</dt><dd className="tabular-nums">{settlementMoney(expectedCents)}</dd>
              </div>}
            </dl>
            {!!visibleEntries.length && <button type="button" className="rounded border px-3 py-1" disabled={copyState?.kind === 'busy'}
              onClick={() => void copyVisible()}>
              {copyState?.kind === 'busy' ? 'Copiando…' : 'Copiar participantes exibidos'}
            </button>}
            {copyFeedback === 'success' && <p role="status">Seleção copiada.</p>}
            {copyFeedback === 'error' && <div className="space-y-1">
              <p role="alert">Não foi possível copiar automaticamente. O texto abaixo contém os participantes exibidos.</p>
              <label htmlFor={id + '-copy'} className="block font-medium">Texto do rateio para copiar manualmente</label>
              <textarea id={id + '-copy'} ref={fallbackInput} value={copyText} readOnly rows={4}
                className="w-full rounded border px-2 py-1" />
            </div>}
            {comparison.kind === 'unknown' && <p>O valor da despesa não está disponível para conferir o total do rateio.</p>}
            {comparison.kind === 'equal' && <p role="status">O total do rateio confere com o valor da despesa.</p>}
            {(comparison.kind === 'short' || comparison.kind === 'over') && (
              <p role="status">
                O total do rateio está {settlementMoney(comparison.cents)} {comparison.kind === 'short' ? 'abaixo' : 'acima'} do valor da despesa. Recarregue as despesas para conferir.
              </p>
            )}
          </>
        ))}
        {open && state.kind !== 'forbidden' && state.kind !== 'signed-out' && (
          <button
            type="button"
            className="rounded border px-3 py-1 aria-disabled:opacity-60"
            aria-disabled={state.kind === 'loading'}
            onClick={() => { if (state.kind !== 'loading') { invalidateCopy(); reload(); } }}
          >
            {state.kind !== 'loading' && !rows ? 'Tentar novamente' : 'Recarregar rateio'}
          </button>
        )}
      </div>
    </div>
  );
}
