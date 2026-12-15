'use client';

import { useRef, useState } from 'react';
import { readCollection } from '@/lib/collectionRead';
import { matchesRecordedDecision, type RequestDecision } from '@/lib/requestDecision';
import { useCollectionRead } from './useCollectionRead';

type RemovalRequest = {
  id: string;
  requestedby: string;
  targetuserid: string;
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
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [unconfirmed, setUnconfirmed] = useState<ReadonlySet<string>>(() => new Set());
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'uncertain'; message: string } | null>(null);
  const { state, reload } = useCollectionRead<RemovalRequest>(
    `/api/groups/${divvyId}/removal-requests`, 'requests', 'No requests table found.', { divvyId },
  );

  async function decide(requestId: string, decision: RequestDecision) {
    if (sending.current || unconfirmed.has(requestId) || state.kind !== 'ready' ||
        !state.rows.some(row => row?.id === requestId && row.status === 'pending')) return;
    const action = decision === 'approved' ? 'Aprovar' : 'Rejeitar';
    const note = window.prompt(`${action} o pedido de remoção? Nota opcional:`);
    if (note === null) return;

    sending.current = true;
    setSendingId(requestId);
    setFeedback(null);
    try {
      await fetch(`/api/groups/${divvyId}/removal-requests/${requestId}/decide`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision, note }),
      }).catch(() => null);
      // The dedicated list only includes pending requests. A disappearing row cannot prove a decision.
      const result = await readCollection<unknown>(
        `/api/groups/${divvyId}/requests`, 'requests', new AbortController().signal,
        'No requests table found.', { divvyId },
      );
      if (result?.kind !== 'ready' || !matchesRecordedDecision(result.rows, requestId, decision)) throw new Error();
      setFeedback({
        kind: 'success',
        message: decision === 'approved' ? 'O pedido consta como aprovado.' : 'O pedido consta como rejeitado.',
      });
    } catch {
      setUnconfirmed(previous => new Set(previous).add(requestId));
      setFeedback({
        kind: 'uncertain',
        message: 'Não foi possível confirmar a decisão. Confira o pedido em Solicitações e a lista de integrantes antes de tentar novamente.',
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

  return (
    <div className="border rounded p-4 space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Pedidos de remoção</h2>
        <button className="border rounded px-3 py-1" onClick={reload} type="button" disabled={state.kind === 'loading' || sendingId !== null}>
          Recarregar
        </button>
      </div>

      {feedback && <p role={feedback.kind === 'uncertain' ? 'alert' : 'status'}>{feedback.message}</p>}

      {state.kind === 'loading' ? (
        <p role="status">Carregando pedidos de remoção…</p>
      ) : state.kind === 'unavailable' ? (
        <p role="status">Os pedidos de remoção não estão disponíveis neste ambiente.</p>
      ) : state.kind !== 'ready' ? (
        <p role="alert">Não foi possível carregar os pedidos de remoção. Clique em Recarregar.</p>
      ) : (
        <div className="space-y-2">
          {state.rows.map((r) => (
            <div key={r.id} className="border rounded p-3 space-y-2">
              <div className="text-sm space-y-1">
                <div>
                  <span className="opacity-70">Remover:</span>{' '}
                  <b>{r.targetuseremail ?? r.targetuserid}</b>
                </div>
                <div>
                  <span className="opacity-70">Solicitado por:</span>{' '}
                  <b>{r.requestedbyemail ?? r.requestedby}</b>
                </div>
                {r.reason && (
                  <div>
                    <span className="opacity-70">Motivo:</span> <b>{r.reason}</b>
                  </div>
                )}
              </div>

              {r.status === 'pending' && (unconfirmed.has(r.id) ? (
                <p className="text-sm">Decisão não confirmada. Confira também a lista de integrantes antes de reenviar.</p>
              ) : (
                <div className="flex gap-2">
                  <button type="button" className="border rounded px-3 py-1" disabled={sendingId !== null} onClick={() => decide(r.id, 'approved')}>
                    Aprovar
                  </button>
                  <button type="button" className="border rounded px-3 py-1" disabled={sendingId !== null} onClick={() => decide(r.id, 'rejected')}>
                    Rejeitar
                  </button>
                  {sendingId === r.id && <span role="status">Registrando decisão…</span>}
                </div>
              ))}
            </div>
          ))}
          {state.rows.length === 0 && <p className="opacity-70">Nenhum pedido pendente.</p>}
        </div>
      )}
    </div>
  );
}
