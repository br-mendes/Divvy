'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { readDashboardGroups, type DashboardGroup } from '@/lib/dashboardGroups';
import { searchGroups } from '@/lib/groupSearch';
import { groupPickerFilter, groupPickerGroups, type GroupPickerFilter } from '@/lib/groupPickerChoices';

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
  const [filter, setFilter] = useState<GroupPickerFilter>('all');
  const retryFocus = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const failure = useRef<HTMLButtonElement>(null);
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

  const rows = state.kind === 'success' ? state.groups : [];
  const { eligible, activeCount, archivedCount } = useMemo(
    () => groupPickerGroups(rows, action === 'create', filter), [rows, action, filter],
  );
  const visible = useMemo(() => searchGroups(eligible, query), [eligible, query]);
  const filtered = Boolean(query.trim() || filter !== 'all');
  function resetChoices() {
    setQuery('');
    setFilter('all');
    search.current?.focus();
  }

  useEffect(() => {
    if (!retryFocus.current || state.kind === 'loading') return;
    retryFocus.current = false;
    (search.current ?? failure.current ?? heading.current)?.focus();
  }, [state.kind]);

  return (
    <main className="mx-auto max-w-xl space-y-5 px-5 py-10">
      <Link href="/dashboard" className="text-sm underline">Meus grupos</Link>
      <h1 ref={heading} tabIndex={-1} className="text-2xl font-semibold">{title}</h1>
      {action === 'expenses' && <Link className="inline-block rounded-lg bg-teal-700 px-4 py-2 text-white" href="/dashboard/expenses/create">Nova despesa</Link>}
      {state.kind === 'unauthenticated' ? <div>
        <p role="alert">Sua sessão terminou. Entre novamente para escolher um grupo.</p>
        <Link className="underline" href={'/auth/login?redirect=' + encodeURIComponent(path)}>Entrar novamente</Link>
      </div> : state.kind === 'unavailable' ? <div>
        <p role="alert">Não foi possível carregar os grupos.</p>
        <button ref={failure} type="button" className="underline" onClick={() => {
          retryFocus.current = true;
          setState({kind:'loading'});
          setRetry(n => n + 1);
        }}>Tentar novamente</button>
      </div> : state.kind === 'loading' ? <p role="status">Carregando grupos…</p> : rows.length === 0 || (action === 'create' && activeCount === 0) ?
        <div className="space-y-2">
          <p>{state.kind === 'success' && state.groups.length > 0 && action === 'create'
            ? archivedCount === rows.length
              ? 'Seus grupos estão arquivados. Crie um grupo ativo para lançar uma despesa.'
              : 'Nenhum grupo disponível foi confirmado como ativo para lançar uma despesa.'
            : 'Você ainda não participa de nenhum grupo.'}</p>
          <Link className="underline" href="/dashboard/create-divvy">Criar grupo</Link>
        </div> : <>
          <p>Escolha o grupo para continuar.</p>
          <label className="block text-sm font-medium">Buscar grupos
            <input ref={search} type="search" className="mt-1 block w-full rounded border p-2" value={query}
              onChange={event => setQuery(event.currentTarget.value)} placeholder="Nome ou descrição" />
          </label>
          {action !== 'create' && <label className="block text-sm font-medium">Situação do grupo
            <select className="mt-1 block w-full rounded border p-2" value={filter}
              onChange={event => setFilter(groupPickerFilter(event.currentTarget.value))}>
              <option value="all">Todos ({rows.length})</option>
              <option value="active">Ativos ({activeCount})</option>
              <option value="archived">Arquivados ({archivedCount})</option>
            </select>
          </label>}
          {filtered && <p role="status">{visible.length ? `${visible.length} de ${eligible.length} grupos exibidos.`
            : 'Nenhum grupo corresponde aos filtros.'}</p>}
          {filtered && <button type="button" className="underline" onClick={resetChoices}>
            {filter === 'all' ? 'Limpar busca' : 'Limpar filtros'}
          </button>}
          <ul className="space-y-3">
            {visible.map(g => <li key={g.id}>
              <Link href={`/groups/${encodeURIComponent(g.id)}?tab=${tab}`}
                className="flex items-center justify-between gap-2 rounded-lg border p-4 hover:border-teal-600">
                <span className="min-w-0 break-words">
                  <span className="block font-medium">{g.name}{g.isarchived === true ? ' (arquivado)'
                    : g.isarchived !== false ? ' (situação não informada)' : ''}</span>
                  {g.description?.trim() && <span className="block text-sm text-gray-600">{g.description.trim()}</span>}
                </span>
                <span className="shrink-0" aria-hidden>→</span>
              </Link>
            </li>)}
          </ul>
        </>}
    </main>
  );
}
