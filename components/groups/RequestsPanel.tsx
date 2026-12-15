'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { readCollection } from '@/lib/collectionRead';
import { matchesRecordedDecision, recordedFinalRequestStatus, type RequestDecision } from '@/lib/requestDecision';
import { useCollectionRead } from './useCollectionRead';
import { filterRequestHistory, matchesRequestSearch, orderRequestHistory, requestHistoryDate, requestStatusLabels, type RequestHistoryOrder, type RequestStatus } from '@/lib/requestHistoryPresentation';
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

type Props = { divvyId: string; members: { userid?: string; email?: string | null }[] };
type DecisionDraft = { id: string; action: 'approve' | 'reject' };

export function RequestsPanel(props: Props) {
  return <GroupedRequestsPanel key={props.divvyId} {...props} />;
}

function GroupedRequestsPanel({ divvyId, members }: Props) {
  const { state, reload } = useCollectionRead<ReqRow>(
    `/api/groups/${divvyId}/requests`, 'requests', 'No requests table found.', { divvyId },
  );
  const [notice, setNotice] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(
    null
  );
  const [busyId, setBusyId] = useState<string | null>(null);
  const sending = useRef(false);
  const [unconfirmed, setUnconfirmed] = useState<ReadonlyMap<string, RequestDecision>>(() => new Map());
  const [verified, setVerified] = useState<ReadonlySet<string>>(() => new Set());
  const [draft, setDraft] = useState<DecisionDraft | null>(null);
  const [query, setQuery] = useState('');
  const [order, setOrder] = useState<RequestHistoryOrder>('newest');
  const [checking, setChecking] = useState(false);
  const reviewHeading = useRef<HTMLHeadingElement>(null);
  const reviewTrigger = useRef<HTMLButtonElement>(null);
  const listHeading = useRef<HTMLHeadingElement>(null);
  const searchId = useId();
  const searchInput = useRef<HTMLInputElement>(null);
  const reviewId = useId();
  useEffect(() => { if (draft) reviewHeading.current?.focus(); }, [draft]);

  const statusId = useId();
  const [filter, setFilter] = useState<{ groupId: string; status: RequestStatus | 'all' }>({groupId: divvyId, status: 'all'});
  const selected = filter.groupId === divvyId ? filter.status : 'all';
  const rows = state.kind === 'ready' ? state.rows : [];

  const emailById = useMemo(() => {
    const m = new Map<string, string>();
    (members ?? []).forEach(x => { if (x.userid && x.email?.trim()) m.set(x.userid, x.email); });
    return m;
  }, [members]);

  const visible = orderRequestHistory(filterRequestHistory(rows, selected), order).filter(row => matchesRequestSearch(query, [
    emailById.get(row.requested_by), emailById.get(row.target_userid), row.reason,
  ]));

  function checkRecordedHistory() {
    return readCollection<ReqRow>(
      `/api/groups/${divvyId}/requests`, 'requests', new AbortController().signal,
      'No requests table found.', { divvyId },
    );
  }

  async function recheckDecisions() {
    if (sending.current || !unconfirmed.size) return;
    sending.current = true;
    setChecking(true);
    setNotice(null);
    try {
      const result = await checkRecordedHistory();
      if (result?.kind !== 'ready') throw new Error();
      const resolved = [...unconfirmed].flatMap(([id, decision]) => {
        const status = recordedFinalRequestStatus(result.rows, id);
        return status ? [{id, status, expected: decision}] : [];
      });
      const different = resolved.filter(item => item.status !== item.expected);
      setVerified(previous => new Set([...previous, ...resolved.map(item => item.id)]));
      setUnconfirmed(previous => {
        const next = new Map(previous);
        resolved.forEach(item => next.delete(item.id));
        return next;
      });
      const outcome = resolved.length
        ? `${resolved.length} de ${unconfirmed.size} solicitações já constam como encerradas no histórico.`
        : 'O histórico ainda não confirmou o encerramento das solicitações consultadas.';
      const detail = different.length
        ? ' A decisão registrada não foi a solicitada nestes casos: ' + different.map(item => requestStatusLabels[item.status]).join(', ') + '.'
        : '';
      setNotice({type:'info',message: outcome + detail + ' Nenhuma decisão foi reenviada.'});
    } catch {
      setNotice({type:'error',message:'Não foi possível conferir o histórico agora. Nenhuma decisão foi reenviada.'});
    } finally {
      sending.current = false;
      setChecking(false);
      reload();
    }
  }

  function cancelReview() {
    const trigger = reviewTrigger.current;
    setDraft(null);
    requestAnimationFrame(() => {
      if (trigger?.isConnected && !trigger.disabled) trigger.focus();
      else listHeading.current?.focus();
    });
  }

  async function decide(id: string, action: 'approve' | 'reject') {
    if (sending.current || unconfirmed.has(id) || verified.has(id) || state.kind !== 'ready' ||
        !state.rows.some(row => row?.id === id && row.status === 'pending')) return;
    if (!draft || draft.id !== id || draft.action !== action) return;
    setDraft(null);
    listHeading.current?.focus();
    sending.current = true;
    setBusyId(id);
    setNotice(null);
    const decision: RequestDecision = action === 'approve' ? 'approved' : 'rejected';
    try {
      await fetch(`/api/groups/${divvyId}/requests/${id}/${action}`, { method: 'POST' }).catch(() => null);
      const result = await checkRecordedHistory();
      if (result?.kind !== 'ready' || !matchesRecordedDecision(result.rows, id, decision)) throw new Error();
      setVerified(previous => new Set(previous).add(id));
      setNotice({ type: 'info', message: decision === 'approved'
        ? 'A solicitação consta como aprovada.' : 'A solicitação consta como rejeitada.' });
    } catch {
      setUnconfirmed(previous => new Map(previous).set(id, decision));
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
        <h2 ref={listHeading} tabIndex={-1} className="font-semibold">Solicitações</h2>
        <div className="text-sm opacity-70">
          Acompanhe os pedidos pendentes e consulte as decisões anteriores.
        </div>
        <button className="border rounded px-3 py-1" onClick={reload} type="button" disabled={state.kind === 'loading' || busyId !== null || !!draft || checking}>
          Recarregar
        </button>
        {unconfirmed.size > 0 && <div className="space-y-1">
          <p className="text-sm">Há decisões aguardando conferência. A consulta não grava nem reenvia uma decisão.</p>
          <button type="button" className="rounded border px-3 py-1" disabled={busyId !== null || !!draft || checking}
            onClick={() => void recheckDecisions()}>{checking ? 'Conferindo…' : 'Conferir decisões no histórico'}</button>
        </div>}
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
          <div className="flex flex-wrap items-end gap-2 text-sm">
            <div>
              <label htmlFor={searchId} className="block">Buscar solicitações</label>
              <input ref={searchInput} id={searchId} type="search" value={query} placeholder="Solicitante, membro ou motivo"
                onChange={event => setQuery(event.currentTarget.value)} disabled={!!draft} className="w-full rounded border bg-transparent px-2 py-1" />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <label htmlFor={statusId}>Status da solicitação</label>
            <select id={statusId} value={selected} disabled={!!draft} onChange={event => setFilter({ groupId: divvyId, status: event.target.value as RequestStatus | 'all' })} className="rounded border bg-transparent px-2 py-1">
              <option value="all">Todos</option>
              {(Object.keys(requestStatusLabels) as RequestStatus[]).map(status => <option key={status} value={status}>{requestStatusLabels[status]}</option>)}
            </select>
            <label>Ordenar solicitações{' '}
              <select value={order} disabled={!!draft} onChange={event => setOrder(event.currentTarget.value as RequestHistoryOrder)} className="rounded border bg-transparent px-2 py-1">
                <option value="newest">Mais recentes primeiro</option>
                <option value="oldest">Mais antigas primeiro</option>
              </select>
            </label>
            {(query || selected !== 'all' || order !== 'newest') && <button type="button" className="rounded border px-2 py-1" disabled={!!draft} onClick={() => {
              setQuery(''); setFilter({groupId: divvyId, status: 'all'}); setOrder('newest'); searchInput.current?.focus();
            }}>Restaurar solicitações</button>}
            <span role="status">{visible.length} de {rows.length} solicitações exibidas.</span>
          </div>
          {!visible.length && <p>Nenhuma solicitação corresponde à busca e ao status selecionados.</p>}
          {visible.map((r) => (

            <div key={r.id} className="border rounded p-3 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="font-medium truncate">
                  {r.type === 'remove_member' ? 'Remover membro' : r.type}
                  {' • '}{requestStatusLabels[r.status] ?? 'Status não informado'}
                </div>
                <div className="space-y-1 break-words text-xs opacity-70">
                  <p>Solicitado por: <b>{emailById.get(r.requested_by) ?? 'Não identificado na lista atual'}</b></p>
                  <p>Membro indicado: <b>{emailById.get(r.target_userid) ?? 'Não identificado na lista atual'}</b></p>
                  {r.reason && <p>Motivo: {r.reason}</p>}
                  {requestHistoryDate(r.createdat) && <p>Solicitado em: <time dateTime={r.createdat}>{requestHistoryDate(r.createdat)}</time> (Brasília)</p>}
                </div>
              </div>

              {r.status === 'pending' && draft?.id === r.id ? (
                <form aria-labelledby={reviewId} onKeyDown={event => {
                  if (event.key === 'Escape' && !event.defaultPrevented) { event.preventDefault(); cancelReview(); }
                }} className="w-full space-y-2 rounded border p-3"
                  onSubmit={event => {event.preventDefault(); void decide(draft.id, draft.action);}}>
                  <h3 id={reviewId} ref={reviewHeading} tabIndex={-1} className="font-semibold">{draft.action === 'approve' ? 'Revisar aprovação' : 'Revisar rejeição'}</h3>
                  <p className="break-words text-sm">Membro indicado: <b>{emailById.get(r.target_userid) ?? 'Não identificado na lista atual'}</b>.</p>
                  <p className="text-sm">{draft.action === 'approve' ? 'A aprovação pode remover esse membro do grupo.' : 'A rejeição não aprova a remoção desse membro.'}</p>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className="rounded border px-3 py-1" onClick={cancelReview}>Cancelar revisão</button>
                    <button type="submit" className="rounded border px-3 py-1">{draft.action === 'approve' ? 'Confirmar aprovação' : 'Confirmar rejeição'}</button>
                  </div>
                </form>
              ) : r.status === 'pending' && verified.has(r.id) ? (
                <p className="text-sm">Decisão conferida. Recarregue para atualizar a situação exibida.</p>
              ) : r.status === 'pending' && unconfirmed.has(r.id) ? (
                <p className="text-sm">Decisão não confirmada. Confira o histórico antes de tomar outra ação.</p>
              ) : r.status === 'pending' ? (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    className="border rounded px-3 py-1"
                    type="button"
                    disabled={busyId !== null || !!draft || checking}
                    onClick={event => {reviewTrigger.current = event.currentTarget; setDraft({id:r.id,action:'approve'});}}
                  >
                    {busyId === r.id ? 'Registrando…' : 'Aprovar'}
                  </button>
                  <button
                    className="border rounded px-3 py-1"
                    type="button"
                    disabled={busyId !== null || !!draft || checking}
                    onClick={event => {reviewTrigger.current = event.currentTarget; setDraft({id:r.id,action:'reject'});}}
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
