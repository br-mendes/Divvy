'use client';

import { useMemo, useRef, useState } from 'react';
import { readCollection } from '@/lib/collectionRead';
import { matchesRecordedDecision, type RequestDecision } from '@/lib/requestDecision';
import { useCollectionRead } from './useCollectionRead';
import { Notice } from '@/components/common/Notice';

type ReqRow = {
  id: string;
  divvyid: string;
  type: 'remove_member';
  status: 'pending' | 'approved' | 'rejected' | 'cancelled';
  requested_by: string;
  target_userid: string;
  reason: string | null;
  createdat: string;
};

export function RequestsPanel({ divvyId, members }: { divvyId: string; members: any[] }) {
  const { state, reload } = useCollectionRead<ReqRow>(
    `/api/groups/${divvyId}/requests`, 'requests', 'No requests table found.', { divvyId },
  );
  const [notice, setNotice] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(
    null
  );
  const [busyId, setBusyId] = useState<string | null>(null);
  const sending = useRef(false);
  const [unconfirmed, setUnconfirmed] = useState<ReadonlySet<string>>(() => new Set());

  const emailById = useMemo(() => {
    const m = new Map<string, string>();
    (members ?? []).forEach((x: any) => m.set(x.userid, x.email));
    return m;
  }, [members]);

  async function decide(id: string, action: 'approve' | 'reject') {
    if (sending.current || unconfirmed.has(id) || state.kind !== 'ready' ||
        !state.rows.some(row => row?.id === id && row.status === 'pending')) return;
    if (!window.confirm(action === 'approve' ? 'Aprovar esta solicitação? A aprovação pode remover o membro do grupo.' : 'Rejeitar esta solicitação?')) return;
    sending.current = true;
    setBusyId(id);
    setNotice(null);
    const decision: RequestDecision = action === 'approve' ? 'approved' : 'rejected';
    try {
      await fetch(`/api/groups/${divvyId}/requests/${id}/${action}`, { method: 'POST' }).catch(() => null);
      const result = await readCollection<ReqRow>(
        `/api/groups/${divvyId}/requests`, 'requests', new AbortController().signal,
        'No requests table found.', { divvyId },
      );
      if (result?.kind !== 'ready' || !matchesRecordedDecision(result.rows, id, decision)) throw new Error();
      setNotice({ type: 'info', message: decision === 'approved'
        ? 'A solicitação consta como aprovada.' : 'A solicitação consta como rejeitada.' });
    } catch {
      setUnconfirmed(previous => new Set(previous).add(id));
      setNotice({ type: 'error', message: 'Não foi possível confirmar a decisão. Confira o pedido e os integrantes antes de tentar novamente.' });
    } finally {
      reload();
      sending.current = false;
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-3">
      {notice && <Notice type={notice.type} message={notice.message} onClose={() => setNotice(null)} />}

      <div className="border rounded p-4 space-y-2">
        <div className="font-semibold">Solicitações</div>
        <div className="text-sm opacity-70">
          Aqui aparecem pedidos pendentes (ex.: remover membro) para aprovação.
        </div>
        <button className="border rounded px-3 py-1" onClick={reload} type="button" disabled={state.kind === 'loading' || busyId !== null}>
          Recarregar
        </button>
      </div>

      {state.kind === 'loading' ? (
        <p role="status">Carregando solicitações…</p>
      ) : state.kind === 'unavailable' ? (
        <p role="status">O histórico de solicitações não está disponível neste ambiente.</p>
      ) : state.kind !== 'ready' ? (
        <p role="alert">Não foi possível carregar as solicitações. Clique em Recarregar.</p>
      ) : state.rows.length === 0 ? (
        <div className="opacity-70">Nenhuma solicitação.</div>
      ) : (
        <div className="space-y-2">
          {state.rows.map((r) => (
            <div key={r.id} className="border rounded p-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="font-medium truncate">
                  {r.type === 'remove_member' ? 'Remover membro' : r.type}
                  {r.status !== 'pending' ? ` • ${r.status}` : ''}
                </div>
                <div className="text-xs opacity-70">
                  por <b>{emailById.get(r.requested_by) ?? r.requested_by}</b> → alvo{' '}
                  <b>{emailById.get(r.target_userid) ?? r.target_userid}</b>
                  {r.reason ? ` • ${r.reason}` : ''}
                </div>
              </div>

              {r.status === 'pending' ? (
                <div className="flex items-center gap-2">
                  <button
                    className="border rounded px-3 py-1"
                    type="button"
                    disabled={busyId !== null || unconfirmed.has(r.id)}
                    onClick={() => decide(r.id, 'approve')}
                  >
                    {busyId === r.id ? '...' : 'Aprovar'}
                  </button>
                  <button
                    className="border rounded px-3 py-1"
                    type="button"
                    disabled={busyId !== null || unconfirmed.has(r.id)}
                    onClick={() => decide(r.id, 'reject')}
                  >
                    Rejeitar
                  </button>
                </div>
              ) : (
                <span className="text-xs opacity-70">concluída</span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
