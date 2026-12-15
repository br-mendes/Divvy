'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { readDashboardGroups, type DashboardGroup } from '@/lib/dashboardGroups';
import { filterGroupStatus, searchGroups } from '@/lib/groupSearch';

const destinations = {
  create: ['Nova despesa', 'expenses&new=1', '/dashboard/expenses/create'],
  expenses: ['Despesas', 'expenses', '/dashboard/expenses'],
  balances: ['Saldos', 'balances', '/dashboard/balances'],
} as const;
type Action = keyof typeof destinations;
type PickerState = { kind:'loading' | 'unauthenticated' | 'unavailable' } | { kind:'success';groups:DashboardGroup[] };

export default function GroupPicker({ action }: { action: Action }) {
  return <GroupChoices key={action} action={action} />;
}

function GroupChoices({ action }: { action: Action }) {
  const [state, setState] = useState<PickerState>({kind:'loading'});
  const [query, setQuery] = useState('');
  const [retry, setRetry] = useState(0);
  const [title, tab, path] = destinations[action];
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/groups', { cache: 'no-store', signal: controller.signal })
      .then(readDashboardGroups)
      .then(result => { if (!controller.signal.aborted) setState(result); })
      .catch(() => { if (!controller.signal.aborted) setState({kind:'unavailable'}); });
    return () => controller.abort();
  }, [retry]);

  const eligible = useMemo(() => state.kind !== 'success' ? [] : action === 'create'
    ? filterGroupStatus(state.groups, 'active') : state.groups, [state, action]);
  const visible = useMemo(() => searchGroups(eligible, query), [eligible, query]);

  return (
    <main className="mx-auto max-w-xl space-y-5 px-5 py-10">
      <Link href="/dashboard" className="text-sm underline">Meus grupos</Link>
      <h1 className="text-2xl font-semibold">{title}</h1>
      {action === 'expenses' && <Link className="inline-block rounded-lg bg-teal-700 px-4 py-2 text-white" href="/dashboard/expenses/create">Nova despesa</Link>}
      {state.kind === 'unauthenticated' ? <div>
        <p role="alert">Sua sessão terminou. Entre novamente para escolher um grupo.</p>
        <Link className="underline" href={'/auth/login?redirect=' + encodeURIComponent(path)}>Entrar novamente</Link>
      </div> : state.kind === 'unavailable' ? <div>
        <p role="alert">Não foi possível carregar os grupos.</p>
        <button type="button" className="underline" onClick={() => { setState({kind:'loading'}); setRetry(n => n + 1); }}>Tentar novamente</button>
      </div> : state.kind === 'loading' ? <p role="status">Carregando grupos…</p> : eligible.length === 0 ?
        <div className="space-y-2">
          <p>{state.kind === 'success' && state.groups.length > 0 && action === 'create'
            ? 'Seus grupos estão arquivados. Escolha ou crie um grupo ativo para lançar uma despesa.'
            : 'Você ainda não participa de nenhum grupo.'}</p>
          <Link className="underline" href="/dashboard/create-divvy">Criar grupo</Link>
        </div> : <>
          <p>Escolha o grupo para continuar.</p>
          <label className="block text-sm font-medium">Buscar grupos
            <input type="search" className="mt-1 block w-full rounded border p-2" value={query}
              onChange={event => setQuery(event.currentTarget.value)} placeholder="Nome ou descrição" />
          </label>
          {query.trim() && <p role="status">{visible.length ? `${visible.length} de ${eligible.length} grupos exibidos.`
            : 'Nenhum grupo corresponde à busca.'}</p>}
          {visible.length === 0 && <button type="button" className="underline" onClick={() => setQuery('')}>Limpar busca</button>}
          <ul className="space-y-3">
            {visible.map(g => <li key={g.id}>
              <Link href={`/groups/${encodeURIComponent(g.id)}?tab=${tab}`}
                className="flex items-center justify-between gap-2 rounded-lg border p-4 hover:border-teal-600">
                <span>{g.name}{g.isarchived === true ? ' (arquivado)' : ''}</span><span aria-hidden>→</span>
              </Link>
            </li>)}
          </ul>
        </>}
    </main>
  );
}
