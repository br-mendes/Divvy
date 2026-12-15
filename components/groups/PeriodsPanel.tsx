'use client';

import { useCollectionRead } from './useCollectionRead';
import { useRef, useState } from 'react';
import { periodHistoryView, type PeriodHistoryStatus } from '@/lib/periodHistory';
import { createMutationGate } from '@/lib/mutationGate';
import { confirmsPeriodChange, displayPeriodDay, historicalPeriodRange, selectedClosingRange } from '@/lib/periodPanel';
import { useGroupPeriod } from './useGroupPeriod';
import { useSearchParams } from 'next/navigation';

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
  const rows = state.kind === 'ready' ? state.rows : [];
  const visible = periodHistoryView(rows, historyStatus);
  const [feedback, setFeedback] = useState<{kind: 'status' | 'alert'; message: string} | null>(null);
  const actionsBlocked = state.kind !== 'ready' || busy;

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

  function closeCurrentRange() {
    if (!selected || actionsBlocked || write.current.busy) return;
    const period = `${displayPeriodDay(selected.from)} a ${displayPeriodDay(selected.to)}`;
    if (!window.confirm(`Registrar o fechamento de ${period}? Confira depois o bloqueio das despesas.`)) return;
    void changePeriod(`/api/groups/${divvyId}/periods/close`, {status: 'closed', range: selected}, selected);
  }

  function reopen(periodId: string) {
    if (actionsBlocked || write.current.busy) return;
    if (!window.confirm('Registrar a reabertura deste período? Confira depois a situação das despesas.')) return;
    void changePeriod(`/api/groups/${divvyId}/periods/${periodId}/reopen`, {status:'open', id:periodId});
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
        <button className="border rounded px-4 py-2" type="button" onClick={closeCurrentRange} disabled={actionsBlocked || !selected}>
          Fechar período atual
        </button>
      </div>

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
            <p>Nenhum período com este status.</p>
            <button type="button" className="underline" onClick={() => setHistoryStatus('all')}>Mostrar todos</button>
          </div> : <div className="space-y-2">
            {visible.map((p) => {
              const range = historicalPeriodRange(p.period_from, p.period_to);
              const applied = !!range && range.from === selected?.from && range.to === selected?.to;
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
                </div>

                <div className="flex flex-wrap gap-2">
                  {range && <button className="border rounded px-3 py-1 disabled:opacity-50" type="button" disabled={busy || applied}
                    aria-label={applied ? undefined : 'Usar intervalo de '+displayPeriodDay(range.from)+' a '+displayPeriodDay(range.to)}
                    onClick={() => setPeriod(range.from, range.to)}>{applied ? 'Intervalo aplicado' : 'Usar intervalo'}</button>}
                  {p.status === 'closed' && <button className="border rounded px-3 py-1" type="button" disabled={actionsBlocked}
                    onClick={() => reopen(p.id)}>Reabrir</button>}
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
