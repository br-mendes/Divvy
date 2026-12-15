'use client';

import { useCollectionRead } from './useCollectionRead';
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
  const { state, reload } = useCollectionRead<Period>(
    `/api/groups/${divvyId}/periods`, 'periods', 'No periods table found.',
  );

  async function closeCurrentRange() {
    const from = searchParams.get('from') || '';
    const to = searchParams.get('to') || '';
    if (!from || !to) {
      alert('Defina um período (De/Até) no topo do grupo antes de fechar.');
      return;
    }

    const ok = window.confirm(
      `Fechar período de ${from} até ${to}? Isso bloqueia edições nesse intervalo.`,
    );
    if (!ok) return;

    const res = await fetch(`/api/groups/${divvyId}/periods/close`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to }),
    });
    const data = await res.json();
    if (!res.ok) return alert(data.error ?? 'Erro ao fechar período');

    alert('Período fechado com sucesso.');
    reload();
  }

  async function reopen(periodId: string) {
    const ok = window.confirm('Reabrir este período? Isso libera edições nesse intervalo.');
    if (!ok) return;

    const res = await fetch(`/api/groups/${divvyId}/periods/${periodId}/reopen`, {
      method: 'POST',
    });
    const data = await res.json();
    if (!res.ok) return alert(data.error ?? 'Erro ao reabrir');

    reload();
  }

  return (
    <div className="space-y-4">
      <div className="border rounded p-4 space-y-2">
        <div className="font-semibold">Fechar período</div>
        <p className="text-sm opacity-70">
          Use o seletor de período no topo (De/Até). Depois clique em “Fechar período”.
        </p>
        <button className="border rounded px-4 py-2" type="button" onClick={closeCurrentRange} disabled={state.kind !== 'ready'}>
          Fechar período atual
        </button>
      </div>

      <div className="border rounded p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="font-semibold">Histórico de períodos</div>
          <button className="border rounded px-3 py-1" type="button" onClick={reload} disabled={state.kind === 'loading'}>
            Recarregar
          </button>
        </div>

        {state.kind === 'loading' ? (
          <div role="status">Carregando períodos…</div>
        ) : state.kind === 'error' || state.kind === 'forbidden' ? (
          <div role="alert">Não foi possível carregar os períodos. Clique em Recarregar.</div>
        ) : state.kind === 'unavailable' ? (
          <div role="status">O histórico de períodos não está disponível neste ambiente.</div>
        ) : state.rows.length === 0 ? (
          <div className="opacity-70">Nenhum período fechado ainda.</div>
        ) : (
          <div className="space-y-2">
            {state.rows.map((p) => (
              <div
                key={p.id}
                className="border rounded p-3 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="font-medium truncate">
                    {p.period_from} → {p.period_to}
                  </div>
                  <div className="text-xs opacity-70">
                    Status: <b>{p.status === 'closed' ? 'Fechado' : 'Aberto'}</b>
                  </div>
                </div>

                {p.status === 'closed' ? (
                  <button className="border rounded px-3 py-1" onClick={() => reopen(p.id)}>
                    Reabrir
                  </button>
                ) : (
                  <span className="text-xs opacity-70">aberto</span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
