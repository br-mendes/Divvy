'use client';

import Link from 'next/link';
import { useEffect, useState, useReducer } from 'react';
import {
  coversAllActiveGroups, dashboardMonthLabel, formatDebtCents, readMonthlyObligations, type Obligations,
} from '@/lib/dashboardMonthlyObligations';

const card = 'rounded-lg border border-gray-200 bg-white p-4';

export function GroupObligationsSummary({ groups, onReload, loginRedirect, onShowActive }: {
  groups: { id: string; name: string }[];
  onReload: () => void;
  loginRedirect: '/groups' | '/dashboard';
  onShowActive?: () => void;
}) {
  const [revision, retry] = useReducer((n: number) => n + 1, 0);
  const [state, setState] = useState<Obligations | { kind: 'loading' }>({ kind: 'loading' });

  useEffect(() => {
    const ctl = new AbortController();
    void fetch('/api/dashboard/monthly-obligations', { cache: 'no-store', signal: ctl.signal })
      .then(readMonthlyObligations)
      .then(result => { if (!ctl.signal.aborted) setState(result); })
      .catch(() => { if (!ctl.signal.aborted) setState({ kind: 'unavailable' }); });
    return () => ctl.abort();
  }, [revision]);

  const summary = state.kind === 'ready' && coversAllActiveGroups(state.groups, groups.map(g => g.id)) ? state : null;
  const names = new Map(groups.map(g => [g.id, g.name]));
  return <section aria-label="Resumo de grupos ativos" className="grid gap-3 sm:grid-cols-2">
    <div className={card}>
      <h2 className="font-semibold">Grupos ativos</h2>
      <p className="text-2xl font-bold">{groups.length}</p>
      {onShowActive && <button type="button" className="mt-2 underline" onClick={onShowActive}>Ver só os grupos ativos</button>}
    </div>
    <div className={card}>
      <h2 className="font-semibold">A pagar nos grupos ativos</h2>
      {state.kind === 'loading' ? <p role="status">Consultando valores…</p>
        : state.kind === 'unauthenticated' ? <Link className="underline" href={'/auth/login?redirect=' + encodeURIComponent(loginRedirect)}>Entre novamente para consultar os valores</Link>
        : !summary ? <div>
          {state.kind === 'ready' ? <>
            <p role="alert">A lista de grupos ativos e a consulta de valores não conferem.</p>
            <button type="button" className="mt-1 underline" onClick={onReload}>Atualizar grupos e valores</button>
          </> : <>
            <p role="alert">Não foi possível consultar os valores. A lista de grupos continua disponível.</p>
            <button type="button" className="mt-1 underline" onClick={() => {
              setState({ kind: 'loading' });
              retry();
            }}>Tentar consultar valores novamente</button>
          </>}
        </div>
        : <>
          <details className="mt-1">
            <summary className="cursor-pointer rounded font-medium text-gray-900">
              <span className="text-xl font-bold">{formatDebtCents(summary.total)}</span>
              <span className="ml-2 text-sm underline">Ver valores por grupo</span>
            </summary>
            {groups.length === 0 ? <p className="pt-2 text-sm">Nenhum grupo ativo.</p> : <ul className="space-y-2 pt-2 text-sm">
              {summary.groups.map(row => <li key={row.id} className="break-words border-b pb-1">
                <Link className="underline" href={'/groups/' + encodeURIComponent(row.id)}>
                  {names.get(row.id)?.trim() || 'Grupo sem nome'}
                </Link>
                <div>{formatDebtCents(row.bookedDebtCents + row.projectedRecurrenceCents)}: {formatDebtCents(row.bookedDebtCents)} em aberto + {formatDebtCents(row.projectedRecurrenceCents)} previstos.</div>
              </li>)}
            </ul>}
          </details>
          <p className="mt-2 text-sm">Saldo já em aberto: {formatDebtCents(summary.booked)}</p>
          <p className="text-sm">Recorrências ainda não lançadas em {dashboardMonthLabel(summary.month)}: {formatDebtCents(summary.projected)}</p>
        </>}
    </div>
  </section>;
}
