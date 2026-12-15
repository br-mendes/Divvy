'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { readCollection } from '@/lib/collectionRead';
import { matchesRecordedDecision, recordedFinalRequestStatus, type RequestDecision } from '@/lib/requestDecision';
import { removalPartyLabel, removalRequestQueue, type QueueOrder } from '@/lib/removalRequestQueue';
import { requestHistoryDate, requestStatusLabels } from '@/lib/requestHistoryPresentation';
import { useCollectionRead } from './useCollectionRead';

type RemovalRequest = {
  id: string;
  reason: string | null;
  status: 'pending' | 'approved' | 'rejected' | 'cancelled';
  createdat: string;

  // retornados pelo endpoint melhorado
  requestedbyemail?: string | null;
  targetuseremail?: string | null;
};

export function RemovalRequestsPanel({ divvyId }: { divvyId: string }) {
  return <RemovalRequestsGroup key={divvyId} divvyId={divvyId} />;
}

function RemovalRequestsGroup({ divvyId }: { divvyId: string }) {
  const sending = useRef(false);
  const [draft, setDraft] = useState<{ id: string; decision: RequestDecision; note: string } | null>(null);
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [unconfirmed, setUnconfirmed] = useState<ReadonlyMap<string, RequestDecision>>(() => new Map());
  const [confirmed, setConfirmed] = useState<ReadonlySet<string>>(() => new Set());
  const [checking, setChecking] = useState(false);
  const [query, setQuery] = useState('');
  const [order, setOrder] = useState<QueueOrder>('oldest');
  const heading = useRef<HTMLHeadingElement>(null);
  const review = useRef<HTMLHeadingElement>(null);
  const lastTriggerId = useRef('');
  const prefix = useId();
  const draftId = draft?.id;
  useEffect(() => { if (draftId) review.current?.focus(); }, [draftId]);
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'uncertain'; message: string } | null>(null);
  const { state, reload } = useCollectionRead<RemovalRequest>(
    `/api/groups/${divvyId}/removal-requests`, 'requests', 'No requests table found.', { divvyId },
  );

  const canCheckHistory = state.kind === 'ready' || state.kind === 'error';

  function checkHistory() {
    return readCollection<unknown>(
      `/api/groups/${divvyId}/requests`, 'requests', new AbortController().signal,
      'No requests table found.', { divvyId },
    );
  }

  function cancelReview() {
    setDraft(null);
    requestAnimationFrame(() => {
      const trigger = document.getElementById(lastTriggerId.current);
      (trigger ?? heading.current)?.focus();
    });
  }

  async function recheckHistory() {
    if (sending.current || !unconfirmed.size || !canCheckHistory) return;
    sending.current = true;
    setChecking(true);
    setFeedback(null);
    try {
      const result = await checkHistory();
      if (result?.kind !== 'ready') throw new Error();
      const matches = [...unconfirmed].flatMap(([id, expected]) => {
        const status = recordedFinalRequestStatus(result.rows, id);
        return status ? [{ id, status, expected }] : [];
      });
      const different = matches.filter(item => item.status !== item.expected);
      const detail = different.length ? ' A decisão registrada foi diferente da solicitada: ' +
        different.map(item => requestStatusLabels[item.status]).join(', ') + '.' : '';
      setConfirmed(previous => new Set([...previous, ...matches.map(({ id }) => id)]));
      setUnconfirmed(previous => {
        const remaining = new Map(previous);
        matches.forEach(({ id }) => remaining.delete(id));
        return remaining;
      });
      setFeedback({kind:matches.length ? 'success' : 'uncertain', message:matches.length
        ? `${matches.length} de ${unconfirmed.size} pedidos encerrados no histórico.${detail} Nenhuma decisão foi reenviada.`
        : 'O histórico ainda não confirmou as decisões consultadas. Nenhuma decisão foi reenviada.'});
    } catch {
      setFeedback({kind:'uncertain',message:'Não foi possível conferir o histórico. Nenhuma decisão foi reenviada.'});
    } finally {
      heading.current?.focus();
      reload();
      sending.current = false;
      setChecking(false);
    }
  }

  async function decide(requestId: string, decision: RequestDecision, note: string) {
    if (sending.current || unconfirmed.has(requestId) || confirmed.has(requestId) || state.kind !== 'ready' ||
        !state.rows.some(row => row?.id === requestId && row.status === 'pending')) return;
    if (draft?.id !== requestId || draft.decision !== decision) return;
    sending.current = true;
    heading.current?.focus();
    setDraft(null);
    setSendingId(requestId);
    setFeedback(null);
    try {
      await fetch(`/api/groups/${divvyId}/removal-requests/${requestId}/decide`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision, note: note.trim() }),
      }).catch(() => null);
      // The dedicated list only includes pending requests. A disappearing row cannot prove a decision.
      const result = await checkHistory();
      if (result?.kind !== 'ready' || !matchesRecordedDecision(result.rows, requestId, decision)) throw new Error();
      setConfirmed(previous => new Set(previous).add(requestId));
      setFeedback({
        kind: 'success',
        message: decision === 'approved' ? 'O pedido consta como aprovado.' : 'O pedido consta como rejeitado.',
      });
    } catch {
      setUnconfirmed(previous => new Map(previous).set(requestId, decision));
      setFeedback({
        kind: 'uncertain',
        message: 'Não foi possível confirmar a decisão. Consulte o histórico sem reenviar o pedido.',
      });
    } finally {
      reload();
      sending.current = false;
      setSendingId(null);
    }
  }

  if (state.kind === 'forbidden') {
    // Usuários comuns não precisam ver esse painel
    return null;
  }

  const visible = state.kind === 'ready' ? removalRequestQueue(state.rows, query, order) : [];

  return (
    <div className="border rounded p-4 space-y-3">
      <div className="flex items-center justify-between">
        <h2 ref={heading} tabIndex={-1} className="text-lg font-semibold">Pedidos de remoção</h2>
        <button className="border rounded px-3 py-1" onClick={reload} type="button" disabled={state.kind === 'loading' || sendingId !== null || draft !== null || checking}>
          Recarregar
        </button>
      </div>

      {unconfirmed.size > 0 && <button type="button" className="rounded border px-3 py-1" onClick={() => void recheckHistory()}
        disabled={checking || sendingId !== null || draft !== null || !canCheckHistory}>
        {checking ? 'Conferindo…' : 'Conferir decisões de remoção no histórico'}
      </button>}
      {feedback && <p role={feedback.kind === 'uncertain' ? 'alert' : 'status'}>{feedback.message}</p>}

      {state.kind === 'loading' ? (
        <p role="status">Carregando pedidos de remoção…</p>
      ) : state.kind === 'unavailable' ? (
        <p role="status">Os pedidos de remoção não estão disponíveis neste ambiente.</p>
      ) : state.kind !== 'ready' ? (
        <p role="alert">Não foi possível carregar os pedidos de remoção. Clique em Recarregar.</p>
      ) : (
        <div className="space-y-2">
          {!!state.rows.length && <div className="space-y-2">
            <div className="flex flex-wrap gap-3">
              <label className="block text-sm">Buscar pedidos pendentes
                <input type="search" value={query} disabled={!!draft} className="mt-1 block w-full rounded border bg-transparent px-2 py-1"
                  onChange={event => setQuery(event.currentTarget.value)} />
              </label>
              <label className="block text-sm">Ordenar pedidos pendentes
                <select value={order} disabled={!!draft} className="mt-1 block rounded border bg-transparent px-2 py-1"
                  onChange={event => setOrder(event.currentTarget.value as QueueOrder)}>
                  <option value="oldest">Mais antigos primeiro</option>
                  <option value="newest">Mais recentes primeiro</option>
                </select>
              </label>
            </div>
            <p role="status" className="text-sm">{visible.length} de {state.rows.length} pedidos exibidos.</p>
            {!visible.length && <button type="button" className="underline" onClick={() => setQuery('')}>Limpar busca de pedidos</button>}
          </div>}
          {visible.map((r) => {
            const requestedAt = requestHistoryDate(r.createdat);
            return (
            <div key={r.id} className="border rounded p-3 space-y-2">
              <div className="text-sm space-y-1">
                <div>
                  <span className="opacity-70">Remover:</span>{' '}
                  <b>{removalPartyLabel(r.targetuseremail)}</b>
                </div>
                <div>
                  <span className="opacity-70">Solicitado por:</span>{' '}
                  <b>{removalPartyLabel(r.requestedbyemail)}</b>
                </div>
                {requestedAt && <p>Solicitado em: <time dateTime={r.createdat}>{requestedAt}</time> (Brasília)</p>}
                {r.reason && (
                  <div>
                    <span className="opacity-70">Motivo:</span> <b>{r.reason}</b>
                  </div>
                )}
              </div>

              {r.status === 'pending' && (confirmed.has(r.id) ? (
                <p className="text-sm">Decisão conferida. Recarregue para atualizar a situação exibida.</p>
              ) : unconfirmed.has(r.id) ? (
                <p className="text-sm">Decisão não confirmada. Confira o histórico antes de tomar outra ação.</p>
              ) : draft?.id === r.id ? (
                <form aria-labelledby={prefix + "-review"} onKeyDown={event => {
                  if (event.key === 'Escape' && !event.defaultPrevented) { event.preventDefault(); cancelReview(); }
                }} className="space-y-2" onSubmit={event => { event.preventDefault(); void decide(draft.id, draft.decision, draft.note); }}>
                  <h3 id={prefix + "-review"} ref={review} tabIndex={-1} className="font-semibold">
                    {draft.decision === 'approved' ? 'Revisar aprovação da remoção' : 'Revisar rejeição da remoção'}
                  </h3>
                  <p className="text-sm font-medium">{draft.decision === 'approved' ? 'A aprovação pode remover este membro do grupo.' : 'Confirme a rejeição deste pedido.'}</p>
                  <label className="block text-sm">
                    Nota (opcional)
                    <textarea className="mt-1 block w-full rounded border bg-transparent p-2" value={draft.note} onChange={event => setDraft({ ...draft, note: event.target.value })} />
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <button type="submit" className="rounded border px-3 py-1">{draft.decision === 'approved' ? 'Confirmar aprovação' : 'Confirmar rejeição'}</button>
                    <button type="button" className="rounded border px-3 py-1" onClick={cancelReview}>Cancelar</button>
                  </div>
                </form>
              ) : (
                <div className="flex flex-wrap gap-2">
                  <button type="button" className="border rounded px-3 py-1" id={prefix + '-approve-' + r.id}
                    disabled={sendingId !== null || draft !== null || checking} onClick={event => {
                      lastTriggerId.current = event.currentTarget.id;
                      setDraft({ id: r.id, decision: 'approved', note: '' });
                    }}>
                    Aprovar
                  </button>
                  <button type="button" className="border rounded px-3 py-1" id={prefix + '-reject-' + r.id}
                    disabled={sendingId !== null || draft !== null || checking} onClick={event => {
                      lastTriggerId.current = event.currentTarget.id;
                      setDraft({ id: r.id, decision: 'rejected', note: '' });
                    }}>
                    Rejeitar
                  </button>
                  {sendingId === r.id && <span role="status">Registrando decisão…</span>}
                </div>
              ))}
            </div>
            );
          })}
          {state.rows.length === 0 && <p className="opacity-70">Nenhum pedido pendente.</p>}
        </div>
      )}
    </div>
  );
}
