'use client';

import * as React from 'react';
import Link from 'next/link';
import Button from '@/components/common/Button';
import { GroupObligationsSummary } from '@/components/groups/GroupObligationsSummary';

import { filterGroupStatus, searchGroups } from '@/lib/groupSearch';
import { sortActiveDashboardGroups, type DashboardSortOrder } from '@/lib/dashboardActiveSort';
import { dashboardGroupTypeLabel } from '@/lib/dashboardGroupPresentation';
import { readDashboardGroups, type DashboardGroup } from '@/lib/dashboardGroups';

export default function DashboardClient({monthly=false}:{monthly?:boolean}) {
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<'unauthenticated' | 'unavailable' | null>(null);
  const [activeOrder, setActiveOrder] = React.useState<DashboardSortOrder>('newest');
  const [query, setQuery] = React.useState('');
  const orderId = React.useId();
  const [groups, setGroups] = React.useState<DashboardGroup[]>([]);

  async function load() {
    setLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/groups', { cache: 'no-store' });
      const result = await readDashboardGroups(res);
      if (result.kind === 'success') setGroups(result.groups);
      else setError(result.kind);
    } catch {
      setError('unavailable');
    } finally {
      setLoading(false);
    }
  }

  React.useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const searching = Boolean(query.trim());
  const visible = searchGroups(groups, query);
  const active = sortActiveDashboardGroups(filterGroupStatus(visible, 'active'), activeOrder);
  const archived = filterGroupStatus(visible, 'archived');
  const cards = (rows: DashboardGroup[]) => rows.map(group => {
    const type = dashboardGroupTypeLabel(group.type);
    return <Link key={group.id} href={'/groups/' + encodeURIComponent(group.id)}
      className="block rounded-lg border border-gray-200 bg-white p-4 hover:bg-gray-50">
      <div className="font-semibold">{group.name}</div>
      {type && <div className="text-xs text-gray-600">{type}</div>}
    </Link>;
  });

  return (
    <main className="mx-auto max-w-4xl p-6 space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold">Meus grupos</h1>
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
              <Button variant="outline" onClick={load}>Tentar novamente</Button>
            )}
          </div>
        </div>
      ) : null}

      {!loading && !error && monthly && <GroupObligationsSummary groups={filterGroupStatus(groups,'active')} onReload={()=>void load()} loginRedirect="/dashboard" />}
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
                  <input className="mt-1 block w-full rounded-md border px-3 py-2" type="search"
                    placeholder="Nome ou descrição" value={query} onChange={event=>setQuery(event.currentTarget.value)} />
                </label>
                {searching && <button type="button" className="rounded-md border px-3 py-2 text-sm" onClick={()=>setQuery('')}>Limpar busca</button>}
              </div>
              {searching && visible.length === 0 && <p role="status" className="text-sm text-gray-600">Nenhum grupo corresponde à busca no painel.</p>}
              {(!searching || active.length > 0) && <section aria-label="Grupos ativos" className="grid gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-semibold">Grupos ativos ({active.length})</h2>
                  {active.length > 1 && (
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <label htmlFor={orderId}>Ordenar grupos ativos</label>
                      <select
                        id={orderId}
                        value={activeOrder}
                        onChange={(event) => setActiveOrder(event.target.value === 'name' ? 'name' : 'newest')}
                        className="rounded-md border border-gray-300 bg-white px-2 py-1"
                      >
                        <option value="newest">Mais recentes</option>
                        <option value="name">Nome (A–Z)</option>
                      </select>
                    </div>
                  )}
                </div>
                {active.length ? cards(active) : <p className="text-sm text-gray-600">Nenhum grupo ativo.</p>}
              </section>}
              {archived.length > 0 && <details key={searching ? 'searching' : 'browse'} open={searching} className="space-y-3 rounded-lg border border-gray-200 bg-white p-4">
                <summary className="cursor-pointer font-medium">Grupos arquivados ({archived.length})</summary>
                <div className="grid gap-3">{cards(archived)}</div>
              </details>}
            </>
          )}
        </div>
      ) : null}
    </main>
  );
}
