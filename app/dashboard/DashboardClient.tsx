'use client';

import * as React from 'react';
import Link from 'next/link';
import Button from '@/components/common/Button';
import { GroupObligationsSummary } from '@/components/groups/GroupObligationsSummary';

import { filterGroupStatus, type GroupStatus } from '@/lib/groupSearch';
import { sortActiveDashboardGroups, type DashboardSortOrder } from '@/lib/dashboardActiveSort';
import { dashboardGroupTypeLabel } from '@/lib/dashboardGroupPresentation';
import { dashboardTypeOptions,dashboardVisibleGroups,dashboardGroupPath,DASHBOARD_GROUP_LIMIT } from '@/lib/dashboardBrowsing';
import { readDashboardGroups, type DashboardGroup } from '@/lib/dashboardGroups';

export default function DashboardClient({monthly=false}:{monthly?:boolean}) {
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<'unauthenticated' | 'unavailable' | null>(null);
  const [activeOrder, setActiveOrder] = React.useState<DashboardSortOrder>('newest');
  const [statusFilter, setStatusFilter] = React.useState<GroupStatus>('all');
  const [query, setQuery] = React.useState('');
  const [typeFilter,setTypeFilter]=React.useState('');
  const [activeLimit,setActiveLimit]=React.useState(DASHBOARD_GROUP_LIMIT);
  const [archivedLimit,setArchivedLimit]=React.useState(DASHBOARD_GROUP_LIMIT);
  const titleHeading = React.useRef<HTMLHeadingElement>(null);
  const [focusAfterReload, setFocusAfterReload] = React.useState(false);
  const searchInput = React.useRef<HTMLInputElement>(null);
  const request = React.useRef<AbortController | null>(null);
  const [focusActive, setFocusActive] = React.useState(false);
  const activeHeading=React.useRef<HTMLHeadingElement>(null);
  const archivedHeading=React.useRef<HTMLDivElement>(null);
  function resetLimits(){setActiveLimit(DASHBOARD_GROUP_LIMIT);setArchivedLimit(DASHBOARD_GROUP_LIMIT);}
  const orderId = React.useId();
  const [groups, setGroups] = React.useState<DashboardGroup[]>([]);

  const load = React.useCallback(async () => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/groups', { cache: 'no-store', signal: controller.signal });
      const result = await readDashboardGroups(res);
      if (controller.signal.aborted) return;
      if (result.kind === 'success') setGroups(result.groups);
      else setError(result.kind);
    } catch {
      if (!controller.signal.aborted) setError('unavailable');
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void load();
    return () => request.current?.abort();
  }, [load]);

  React.useEffect(() => {
    if (!focusActive) return;
    activeHeading.current?.focus();
    setFocusActive(false);
  }, [focusActive]);

  React.useEffect(() => {
    if (loading || !focusAfterReload) return;
    titleHeading.current?.focus();
    setFocusAfterReload(false);
  }, [loading, focusAfterReload]);

  function refreshGroups() {
    setFocusAfterReload(true);
    void load();
  }

  function showActiveGroups() {
    setQuery('');
    setTypeFilter('');
    setStatusFilter('active');
    resetLimits();
    setFocusActive(true);
  }

  function clearFilters() {
    setQuery('');
    setTypeFilter('');
    setStatusFilter('all');
    resetLimits();
    searchInput.current?.focus();
  }

  const searching = Boolean(query.trim());
  const kinds=dashboardTypeOptions(groups);
  const selectedType=kinds.some(option=>option.value===typeFilter)?typeFilter:'';
  const filtering=searching||!!selectedType||statusFilter!=='all';
  const visible = dashboardVisibleGroups(groups,query,selectedType,statusFilter);
  const active = sortActiveDashboardGroups(filterGroupStatus(visible, 'active'), activeOrder);
  const archived = filterGroupStatus(visible, 'archived');
  const cards = (rows: DashboardGroup[]) => rows.map(group => {
    const type = dashboardGroupTypeLabel(group.type);
    return <article key={group.id} className="rounded-lg border border-gray-200 bg-white p-4">
      <h3 className="break-words font-semibold"><Link className="underline-offset-4 hover:underline focus-visible:underline"
        href={dashboardGroupPath(group.id)}>{group.name}</Link></h3>
      {type && <p className="text-xs text-gray-600">{type}</p>}
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
        <Link href={dashboardGroupPath(group.id,'expenses')} aria-label={'Ver despesas de '+group.name} className="underline">Despesas</Link>
        <Link href={dashboardGroupPath(group.id,'balances')} aria-label={'Ver saldos de '+group.name} className="underline">Saldos</Link>
      </div>
    </article>;
  });

  return (
    <main className="mx-auto max-w-4xl p-6 space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 ref={titleHeading} tabIndex={-1} className="text-2xl font-bold">Meus grupos</h1>
          <p className="text-sm text-gray-600">Crie um grupo ou entre em um existente para começar.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/groups"
            className="inline-flex items-center justify-center rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium hover:bg-gray-50"
          >
            Ver todos os grupos
          </Link>
          <Link href="/dashboard/create-divvy"
            className="inline-flex items-center justify-center rounded-md bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2">
            + Criar grupo
          </Link>
        </div>
      </div>

      {loading ? <div role="status" className="text-sm text-gray-600">Carregando…</div> : null}

      {error ? (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-red-700">
          <p role="alert" className="text-sm">
            {error === 'unauthenticated'
              ? 'Sua sessão terminou. Entre novamente para ver seus grupos.'
              : 'Não foi possível carregar seus grupos. Tente novamente.'}
          </p>
          <div className="mt-3">
            {error === 'unauthenticated' ? (
              <Link href="/auth/login?redirect=%2Fdashboard" className="inline-flex rounded-md border border-red-300 bg-white px-4 py-2 text-sm font-medium">
                Entrar novamente
              </Link>
            ) : (
              <Button variant="outline" onClick={refreshGroups}>Tentar novamente</Button>
            )}
          </div>
        </div>
      ) : null}

      {!loading && !error && monthly && <GroupObligationsSummary groups={filterGroupStatus(groups,'active')} onReload={refreshGroups}
        loginRedirect="/dashboard" onShowActive={groups.length ? showActiveGroups : undefined} />}
      {!loading && !error ? (
        <div className="grid gap-3">
          {groups.length === 0 ? (
            <div className="rounded-lg border border-gray-200 bg-white p-6 text-sm text-gray-700">
              Você ainda não participa de nenhum grupo.
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-end gap-2">
                <label className="min-w-0 flex-1 text-sm font-medium">Buscar no painel
                  <input ref={searchInput} className="mt-1 block w-full rounded-md border px-3 py-2" type="search"
                    placeholder="Nome ou descrição" value={query} onChange={event=>{setQuery(event.currentTarget.value);resetLimits();}} />
                </label>
                {searching && <button type="button" className="rounded-md border px-3 py-2 text-sm"
                  onClick={()=>{setQuery('');resetLimits();searchInput.current?.focus();}}>Limpar busca</button>}
                <label className="text-sm font-medium">Situação
                  <select className="mt-1 block w-full rounded-md border px-3 py-2" value={statusFilter}
                    onChange={event=>{
                      const status = event.currentTarget.value;
                      setStatusFilter(status === 'active' || status === 'archived' ? status : 'all');
                      resetLimits();
                    }}>
                    <option value="all">Todos os grupos</option>
                    <option value="active">Ativos</option>
                    <option value="archived">Arquivados</option>
                  </select>
                </label>
                {kinds.length>1&&<label className="text-sm font-medium">Tipo de grupo
                  <select className="mt-1 block w-full rounded-md border px-3 py-2" value={selectedType}
                    onChange={event=>{setTypeFilter(event.currentTarget.value);resetLimits();}}>
                    <option value="">Todos os tipos</option>
                    {kinds.map(option=><option key={option.value} value={option.value}>{option.label}</option>)}
                  </select>
                </label>}
                {filtering && <button type="button" className="rounded-md border px-3 py-2 text-sm"
                  onClick={clearFilters}>Limpar filtros do painel</button>}
                <button type="button" className="rounded-md border px-3 py-2 text-sm" onClick={refreshGroups}>
                  Atualizar lista de grupos
                </button>
              </div>
              {filtering && <p role="status" className="text-sm text-gray-600">
                {visible.length > 0
                  ? `${visible.length} de ${groups.length} grupos correspondem aos filtros da lista.`
                  : 'Nenhum grupo corresponde aos filtros do painel.'}
                {monthly && ' Os totais dos cartões incluem todos os grupos ativos.'}
              </p>}
              {(statusFilter==='active' || !filtering || active.length > 0) && <section aria-label="Grupos ativos" className="grid gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 ref={activeHeading} tabIndex={-1} className="font-semibold">Grupos ativos ({active.length})</h2>
                  {active.length > 1 && (
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <label htmlFor={orderId}>Ordenar grupos ativos</label>
                      <select
                        id={orderId}
                        value={activeOrder}
                        onChange={(event) => {setActiveOrder(event.target.value === 'name' ? 'name' : 'newest');setActiveLimit(DASHBOARD_GROUP_LIMIT);}}
                        className="rounded-md border border-gray-300 bg-white px-2 py-1"
                      >
                        <option value="newest">Mais recentes</option>
                        <option value="name">Nome (A–Z)</option>
                      </select>
                    </div>
                  )}
                </div>
                {active.length ? cards(active.slice(0,activeLimit)) : <p className="text-sm text-gray-600">Nenhum grupo ativo.</p>}
                {activeLimit<active.length&&<button type="button" className="justify-self-start rounded border px-3 py-2"
                  onClick={()=>{setActiveLimit(n=>n+DASHBOARD_GROUP_LIMIT);if(activeLimit+DASHBOARD_GROUP_LIMIT>=active.length) activeHeading.current?.focus();}}>
                  Mostrar mais ativos ({active.length-activeLimit} restantes)
                </button>}
              </section>}
              {archived.length > 0 && <details key={filtering ? 'filtering' : 'browse'} open={filtering} className="space-y-3 rounded-lg border border-gray-200 bg-white p-4">
                <summary className="cursor-pointer font-medium">Grupos arquivados ({archived.length})</summary>
                <div ref={archivedHeading} tabIndex={-1} aria-label="Lista de grupos arquivados" className="grid gap-3">
                  {cards(archived.slice(0,archivedLimit))}
                  {archivedLimit<archived.length&&<button type="button" className="justify-self-start rounded border px-3 py-2"
                    onClick={()=>{setArchivedLimit(n=>n+DASHBOARD_GROUP_LIMIT);if(archivedLimit+DASHBOARD_GROUP_LIMIT>=archived.length) archivedHeading.current?.focus();}}>
                    Mostrar mais arquivados ({archived.length-archivedLimit} restantes)
                  </button>}
                </div>
              </details>}
            </>
          )}
        </div>
      ) : null}
    </main>
  );
}
