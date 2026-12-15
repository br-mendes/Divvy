'use client';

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
  const { state, reload } = useCollectionRead<RemovalRequest>(
    `/api/groups/${divvyId}/removal-requests`, 'requests', 'No requests table found.', { divvyId },
  );

  async function decide(requestId: string, decision: 'approved' | 'rejected') {
    const note = window.prompt('Nota (opcional):') ?? '';
    const res = await fetch(`/api/groups/${divvyId}/removal-requests/${requestId}/decide`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ decision, note }),
    });

    const data = await res.json();
    if (!res.ok) return alert(data.error ?? 'Erro ao decidir');
    reload();
  }

  if (state.kind === 'forbidden') {
    // Usuários comuns não precisam ver esse painel
    return null;
  }

  return (
    <div className="border rounded p-4 space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Pedidos de remoção</h2>
        <button className="border rounded px-3 py-1" onClick={reload} type="button" disabled={state.kind === 'loading'}>
          Recarregar
        </button>
      </div>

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

              <div className="flex gap-2">
                <button className="border rounded px-3 py-1" onClick={() => decide(r.id, 'approved')}>
                  Aprovar
                </button>
                <button className="border rounded px-3 py-1" onClick={() => decide(r.id, 'rejected')}>
                  Rejeitar
                </button>
              </div>
            </div>
          ))}
          {state.rows.length === 0 && <p className="opacity-70">Nenhum pedido pendente.</p>}
        </div>
      )}
    </div>
  );
}
