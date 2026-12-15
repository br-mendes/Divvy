'use client';

import Link from 'next/link';
import { GroupObligationsSummary } from './GroupObligationsSummary';
import * as React from 'react';

import { readDashboardGroups, type DashboardGroup } from '@/lib/dashboardGroups';
import { groupCardDate, groupCardMemberLabel } from '@/lib/groupCardPresentation';
import { groupReadSignal } from '@/lib/groupReadDeadline';
import { groupTypesWithSelection } from '@/lib/groupsListNavigation';
import { paginateGroups } from '@/lib/groupPagination';
import { dashboardGroupPath,dashboardTypeOptions,dashboardVisibleGroups } from '@/lib/dashboardBrowsing';
import { dashboardGroupTypeLabel } from '@/lib/dashboardGroupPresentation';
import { sortActiveDashboardGroups,type DashboardSortOrder } from '@/lib/dashboardActiveSort';
import { filterGroupStatus, type GroupStatus } from '@/lib/groupSearch';

export default function GroupsListClient({monthly=false}:{monthly?:boolean}) {
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<'unauthenticated' | 'unavailable' | 'denied' | null>(null);
  const [groups, setGroups] = React.useState<DashboardGroup[]>([]);
  const [requestedPage, setPage] = React.useState(1);
  const [query, setQuery] = React.useState('');
  const [status, setStatus] = React.useState<GroupStatus>('all');
  const [typeFilter,setTypeFilter]=React.useState('');
  const [order,setOrder]=React.useState<DashboardSortOrder>('newest');
  const filtersHeading = React.useRef<HTMLHeadingElement>(null);
  const resultsHeading = React.useRef<HTMLHeadingElement>(null);
  const searchField = React.useRef<HTMLInputElement>(null);
  const errorAction = React.useRef<HTMLAnchorElement | HTMLButtonElement | null>(null);
  const focusAfterLoad = React.useRef(false);
  const focusAfterPaging = React.useRef(false);
  const [attempt, retry] = React.useReducer((n: number) => n + 1, 0);

  React.useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const res = await fetch('/api/groups', { cache: 'no-store', signal: groupReadSignal(controller) });
        const result = await readDashboardGroups(res);
        if (!controller.signal.aborted) {
          if (result.kind === 'success') setGroups(result.groups);
          else {
            setGroups([]);
            setError(res.status === 403 ? 'denied' : result.kind);
          }
        }
      } catch {
        if (!controller.signal.aborted) {
          setGroups([]);
          setError('unavailable');
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void load();
    return () => controller.abort();
  }, [attempt]);

  const types = groupTypesWithSelection(dashboardTypeOptions(groups), typeFilter,
    typeFilter === 'other' ? 'Outros tipos' : dashboardGroupTypeLabel(typeFilter));
  const visible = React.useMemo(() => sortActiveDashboardGroups(
    dashboardVisibleGroups(groups,query,typeFilter,status),order
  ),[groups,query,status,typeFilter,order]);
  const hasFilters = Boolean(query.trim()) || status !== 'all' || !!typeFilter;
  const { page, pageCount, total, start, end, rows } = paginateGroups(visible, requestedPage);

  React.useEffect(() => {
    if (loading || !focusAfterLoad.current) return;
    focusAfterLoad.current = false;
    if (error) errorAction.current?.focus();
    else filtersHeading.current?.focus();
  }, [loading, error]);

  React.useEffect(() => {
    if (loading || error) return;
    if (requestedPage !== page) setPage(page);
    if (!focusAfterPaging.current) return;
    focusAfterPaging.current = false;
    resultsHeading.current?.focus();
  }, [loading, error, page, requestedPage]);

  function refresh() {
    if (loading) return;
    focusAfterLoad.current = true;
    setLoading(true);
    setError(null);
    retry();
  }

  function navigatePage(destination: number) {
    if (destination === page) return;
    focusAfterPaging.current = true;
    setPage(destination);
  }

  if (loading) {
    return <div role="status" className="rounded-lg border border-gray-200 bg-white p-6 text-gray-600">Carregando grupos…</div>;
  }

  if (error) {
    return (
      <div className="space-y-3 rounded-lg border border-red-200 bg-red-50 p-6">
        <p role="alert" className="text-sm text-red-800">
          {error === 'unauthenticated' ? 'Sua sessão expirou. Entre novamente para ver seus grupos.' :
            error === 'denied' ? 'Não foi possível acessar a lista de grupos com esta conta.' : 'Não foi possível carregar seus grupos.'}
        </p>
        {error === 'unauthenticated' ? (
          <Link ref={el => { errorAction.current = el; }} className="underline" href="/auth/login?redirect=%2Fgroups">Entrar novamente</Link>
        ) : (
          <button ref={el => { errorAction.current = el; }} type="button" className="rounded-md border px-3 py-2" onClick={refresh}>Tentar novamente</button>
        )}
      </div>
    );
  }

  const activeGroups = filterGroupStatus(groups, 'active');
  const repeatedNames = new Set<string>();
  const seenNames = new Set<string>();
  for (const group of groups) {
    const name = group.name.trim();
    if (seenNames.has(name)) repeatedNames.add(name);
    seenNames.add(name);
  }
  const summary = monthly ? <GroupObligationsSummary
    groups={activeGroups}
    loginRedirect="/groups"
    onReload={refresh}
    onShowActive={activeGroups.length ? () => {
      setPage(1);
      setQuery('');
      setStatus('active');
      if(typeFilter) setTypeFilter('');
      filtersHeading.current?.focus();
    } : undefined}
  /> : null;
  const listHeader = (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 ref={filtersHeading} tabIndex={-1} className="text-lg font-semibold text-gray-900">Lista de grupos</h2>
      <button type="button" className="rounded-md border px-3 py-2" onClick={refresh}>Atualizar lista</button>
    </div>
  );
  if (groups.length === 0) {
    return (
      <div className="space-y-4">
        {summary}
        {listHeader}
        <div className="rounded-lg border border-gray-200 bg-white p-6 text-gray-700">
        <div className="font-semibold">Nenhum grupo encontrado.</div>
        <p className="mt-1 text-sm text-gray-600">Você ainda não participa de nenhum grupo.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {summary}
      {listHeader}
      <div className="grid max-w-2xl gap-3 sm:grid-cols-[2fr_1fr]">
      <label className="block text-sm font-medium">
        Buscar grupos
        <input
          ref={searchField}
          type="search"
          className="mt-1 block w-full rounded-md border px-3 py-2"
          value={query}
          onChange={event => { setPage(1); setQuery(event.target.value); }}
          placeholder="Nome ou descrição"
        />
      </label>
      <label className="block text-sm font-medium">
        Status do grupo
        <select className="mt-1 block w-full rounded-md border bg-white px-3 py-2"
          value={status} onChange={event => { setPage(1); setStatus(event.target.value as GroupStatus); }}>
          <option value="all">Todos</option>
          <option value="active">Ativos</option>
          <option value="archived">Arquivados</option>
        </select>
      </label>
      <label className="block text-sm font-medium">Tipo de grupo
        <select className="mt-1 block w-full rounded-md border px-3 py-2" value={typeFilter}
          onChange={event=>{setPage(1);setTypeFilter(event.currentTarget.value);}}>
          <option value="">Todos os tipos</option>
          {types.map(t=><option key={t.value} value={t.value}>{t.label}</option>)}
        </select>
      </label>
      <label className="block text-sm font-medium">Ordenar grupos
        <select className="mt-1 block w-full rounded-md border px-3 py-2" value={order}
          onChange={event=>{setPage(1);setOrder(event.currentTarget.value==='name'?'name':'newest');}}>
          <option value="newest">Mais recentes</option><option value="name">Nome (A–Z)</option>
        </select>
      </label>
      </div>
      <h3 ref={resultsHeading} tabIndex={-1} className="text-sm font-semibold text-gray-900">Resultados</h3>
      <p role="status" className="text-sm text-gray-600">
        {total === 0 ? 'Nenhum grupo corresponde aos filtros.' :
          `Mostrando ${start} a ${end} de ${total} ${total === 1 ? 'grupo encontrado' : 'grupos encontrados'}.`}
        {hasFilters && monthly && ' Os filtros afetam só esta lista. Os cartões continuam mostrando todos os grupos ativos.'}
      </p>
      {hasFilters && <button type="button" className="rounded-md border px-3 py-2" onClick={() => {
        setPage(1);
        setQuery('');
        setStatus('all');
        setTypeFilter('');
        searchField.current?.focus();
      }}>Limpar filtros</button>}
      <div className="grid gap-4 md:grid-cols-2">
      {rows.map((g) => {
        const created = groupCardDate(g.createdat, g.created_at);
        const count = groupCardMemberLabel(g.members_count);
        const type = dashboardGroupTypeLabel(g.type);
        const name = g.name.trim() || 'Grupo sem nome';
        const groupLabel = repeatedNames.has(g.name.trim()) ? `${name} (${g.id.slice(0, 8)})` : name;
        return (
          <article key={g.id} className="min-w-0 space-y-3 rounded-lg border border-gray-200 bg-white p-5 shadow-sm">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h4 className="break-words text-lg font-semibold text-gray-900">
                  <Link href={dashboardGroupPath(g.id)} aria-label={groupLabel}
                    className="underline-offset-4 hover:underline focus-visible:underline">{name}</Link>
                </h4>
                {type && <span className="mr-2 inline-block rounded bg-slate-100 px-2 py-0.5 text-xs">{type}</span>}
                {g.isarchived === true && <span className="inline-block rounded bg-gray-100 px-2 py-0.5 text-xs text-gray-700">Arquivado</span>}
                <p className="mt-1 line-clamp-2 break-words text-sm text-gray-600">{g.description || 'Sem descrição.'}</p>
              </div>
              <div className="shrink-0 text-right text-xs text-gray-500">
                <div className="font-mono">{g.id.slice(0, 8)}…</div>
                {count && <div>{count}</div>}
              </div>
            </div>
            {created && <p className="text-xs text-gray-500">Criado em {created}</p>}
            <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
              <Link href={dashboardGroupPath(g.id, 'expenses')} aria-label={`Ver despesas de ${groupLabel}`} className="underline">
                Despesas
              </Link>
              <Link href={dashboardGroupPath(g.id, 'balances')} aria-label={`Ver saldos de ${groupLabel}`} className="underline">
                Saldos
              </Link>
            </div>
          </article>
        );
      })}
      </div>
      {pageCount > 1 && <nav aria-label="Paginação de grupos" className="flex flex-wrap items-center gap-3">
        <button type="button" className="rounded border px-3 py-2 disabled:opacity-50" disabled={page === 1}
          onClick={() => navigatePage(page - 1)}>Anterior</button>
        {pageCount<=100
          ? <label className="text-sm">Ir para a página <select value={page} className="rounded border px-2 py-2"
            onChange={event=>navigatePage(Number(event.currentTarget.value))}>
            {Array.from({length:pageCount},(_,i)=><option key={i+1} value={i+1}>{i+1}</option>)}
          </select> de {pageCount}</label>
          : <span>Página {page} de {pageCount}</span>}
        <button type="button" className="rounded border px-3 py-2 disabled:opacity-50" disabled={page === pageCount}
          onClick={() => navigatePage(page + 1)}>Próxima</button>
      </nav>}
    </div>
  );
}
