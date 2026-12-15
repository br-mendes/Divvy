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
  const [draft, setDraft] = useState<{ id: string; decision: RequestDecision; note: string } | null>(null);
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [unconfirmed, setUnconfirmed] = useState<ReadonlySet<string>>(() => new Set());
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'uncertain'; message: string } | null>(null);
  const { state, reload } = useCollectionRead<RemovalRequest>(
    `/api/groups/${divvyId}/removal-requests`, 'requests', 'No requests table found.', { divvyId },
  );

  async function decide(requestId: string, decision: RequestDecision, note: string) {
    if (sending.current || unconfirmed.has(requestId) || state.kind !== 'ready' ||
        !state.rows.some(row => row?.id === requestId && row.status === 'pending')) return;
    sending.current = true;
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
        <button className="border rounded px-3 py-1" onClick={reload} type="button" disabled={state.kind === 'loading' || sendingId !== null || draft !== null}>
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
              ) : draft?.id === r.id ? (
                <form className="space-y-2" onSubmit={event => { event.preventDefault(); void decide(draft.id, draft.decision, draft.note); }}>
                  <p className="text-sm font-medium">{draft.decision === 'approved' ? 'A aprovação pode remover este membro do grupo.' : 'Confirme a rejeição deste pedido.'}</p>
                  <label className="block text-sm">
                    Nota (opcional)
                    <textarea autoFocus className="mt-1 block w-full rounded border bg-transparent p-2" value={draft.note} onChange={event => setDraft({ ...draft, note: event.target.value })} />
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <button type="submit" className="rounded border px-3 py-1">{draft.decision === 'approved' ? 'Confirmar aprovação' : 'Confirmar rejeição'}</button>
                    <button type="button" className="rounded border px-3 py-1" onClick={() => setDraft(null)}>Cancelar</button>
                  </div>
                </form>
              ) : (
                <div className="flex flex-wrap gap-2">
                  <button type="button" className="border rounded px-3 py-1" disabled={sendingId !== null || draft !== null} onClick={() => setDraft({ id: r.id, decision: 'approved', note: '' })}>
                    Aprovar
                  </button>
                  <button type="button" className="border rounded px-3 py-1" disabled={sendingId !== null || draft !== null} onClick={() => setDraft({ id: r.id, decision: 'rejected', note: '' })}>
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
