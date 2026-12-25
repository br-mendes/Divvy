'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import * as React from 'react';

import { BalancesPanel } from '@/components/groups/BalancesPanel';
import { CategoriesPanel } from '@/components/groups/CategoriesPanel';
import GroupTabs from '@/components/groups/GroupTabs';
import { GROUP_SECTIONS, groupSectionHref, resolveGroupSection,type GroupTabKey } from '@/lib/groupSectionNavigation';
import { InvitesPanel } from '@/components/groups/InvitesPanel';
import { MembersPanel } from '@/components/groups/MembersPanel';
import { GroupDeparture } from '@/components/groups/GroupDeparture';
import { departureRole } from '@/lib/groupDeparture';
import { SettlementPaymentsPanel } from '@/components/groups/SettlementPaymentsPanel';
import { PeriodPicker } from '@/components/groups/PeriodPicker';
import { PeriodsPanel } from '@/components/groups/PeriodsPanel';
import { RemovalRequestsPanel } from '@/components/groups/RemovalRequestsPanel';
import { FixedGroupSetting } from '@/components/groups/FixedGroupSetting';
import { GroupClosureControls } from '@/components/groups/GroupClosureControls';
import { ClosedRecurrenceProjection } from '@/components/groups/ClosedRecurrenceProjection';
import { fixedGroupType } from '@/lib/recurrenceProjection';
import { RecurringPanel } from '@/components/groups/RecurringPanel';
import { RequestsPanel } from '@/components/groups/RequestsPanel';
import ExpenseForm from '@/components/expense/ExpenseForm';
import { displayedExpenseAmount, displayedExpenseCategory, displayedExpenseDate } from '@/lib/expenseDisplay';
import { filterListedExpenses, listedExpenseCategoryOptions } from '@/lib/expenseListSearch';
import { displayedExpensePayer, expenseListView, expenseSort, listedExpensePayers, type ExpenseSort } from '@/lib/expenseListView';
import { EXPENSE_CARD_BATCH, expenseCardWindow, expenseLockFilter, expenseMonthlyBreakdown,
  listExpenseLock, lockedExpenseRows, type ExpenseLockFilter } from '@/lib/expenseListInspection';
import { EMPTY_AMOUNT_BOUNDS, EMPTY_AMOUNT_DRAFT, filterListedExpenseAmounts, readExpenseAmountBounds,
  type ExpenseAmountBounds, type ExpenseAmountDraft } from '@/lib/expenseAmountFilter';
import { hasScopedExpenseRows } from '@/lib/expenseListReceipt';
import { formatExpenseAmount } from '@/lib/expenseAmountInput';
import { readGroupPeriodQuery } from '@/lib/groupPeriod';
import { groupHeaderDate } from '@/lib/groupHeaderDate';
import { expenseCsvFilename, expenseCsvPeriodLabel } from '@/lib/expenseCsv';
import { uuid } from '@/lib/recurrence';
import { GroupCsvDownloadError, readGroupCsvDownload } from '@/lib/groupCsvDownload';
import { groupCsvExportRange, type GroupCsvScope } from '@/lib/groupCsvExportScope';
import { ExpenseSplitDetails } from './ExpenseSplitDetails';
import { ExpenseAttachments } from './ExpenseAttachments';
import { useCollectionRead } from './useCollectionRead';
import { readGroupOverview, type GroupOverview } from '@/lib/groupOverview';
import { createMutationGate } from '@/lib/mutationGate';
import { Modal } from '@/components/ui/Modal';

type AnyObj = Record<string, unknown>;

type Member = {
  id: string;
  userid: string;
  email: string | null;
  role: 'admin' | 'member' | 'owner' | string;
  joinedat: string | null;
};

type Expense = {
  id: string;
  divvyId: string;
  paidByUserId: string | null;
  amount: number;
  category: string | null;
  description: string;
  date: string | null;
  createdAt: string | null;
  locked: boolean;
};

function pick(obj: AnyObj | null | undefined, ...keys: string[]) {
  if (!obj) return undefined;
  for (const k of keys) {
    const v = obj[k];
    if (v !== undefined && v !== null) return v;
  }
  return undefined;
}

export default function GroupPageClient({ divvyId, recurring = false, recurringRules = false, settlementLedger = false }: { divvyId: string; recurring?: boolean; recurringRules?: boolean; settlementLedger?: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [departedGroup, setDepartedGroup] = React.useState<string | null>(null);

  const [exportScope,setExportScope]=React.useState<GroupCsvScope>('screen');
  const [exportDates,setExportDates]=React.useState({from:'',to:''});
  const exportScopeId=React.useId();
  const exportDatesRef=React.useRef<HTMLInputElement>(null);
  const requestedExportDates=React.useRef(false);
  const {params:exportParams,period:chosenPeriod,problem:exportDateError}=groupCsvExportRange(exportScope,searchParams,exportDates);
  const exportHref=chosenPeriod && uuid(divvyId)
    ? `/api/groups/${encodeURIComponent(divvyId)}/expenses/export.csv${exportParams.size?'?'+exportParams:''}` : null;
  const exportKey=exportScope+'|'+exportHref;
  const downloadName=chosenPeriod && uuid(divvyId)?expenseCsvFilename(divvyId,chosenPeriod):null;
  React.useEffect(()=>{
    if(exportScope==='custom'&&requestedExportDates.current){
      requestedExportDates.current=false;
      exportDatesRef.current?.focus();
    }
  },[exportScope]);

  const tab = resolveGroupSection(searchParams,recurring);
  const sectionId=React.useId();
  const sectionHeading=React.useRef<HTMLDivElement>(null);
  const requestedTab=React.useRef<GroupTabKey|null>(null);
  React.useEffect(()=>{
    if(requestedTab.current===tab && sectionHeading.current){
      requestedTab.current=null;
      sectionHeading.current.focus();
    }
  },[tab]);

  const [overview, setOverview] = React.useState<GroupOverview<Member>>();
  const [attempt, refreshOverview] = React.useReducer((n: number) => n + 1, 0);
  const loadingGroup = !overview;
  const group = overview?.kind === 'ready' ? overview.group : null;
  const members = React.useMemo(() => overview?.kind === 'ready' ? overview.members : [], [overview]);
  const allowNew = Boolean(group && !group.isarchived);

  const [expenseSearch, setExpenseSearch] = React.useState({groupId: divvyId, text: ''});
  const {params:expensesParams,issue:expensesPeriodIssue} = readGroupPeriodQuery(searchParams);
  const categoryScope = divvyId + '|' + expensesParams.toString();
  const [expenseLock, setExpenseLock] = React.useState<{ scope: string; value: ExpenseLockFilter }>({scope: categoryScope, value: 'all'});
  const [expenseWindow, setExpenseWindow] = React.useState({scope: '', limit: EXPENSE_CARD_BATCH});
  const expenseRangeId = React.useId();
  const minAmountInput = React.useRef<HTMLInputElement>(null);
  const maxAmountInput = React.useRef<HTMLInputElement>(null);
  const [expenseRange, setExpenseRange] = React.useState<{
    scope: string; draft: ExpenseAmountDraft; applied: ExpenseAmountBounds;
    error?: { message: string; field: keyof ExpenseAmountDraft };
  }>({scope: categoryScope, draft: EMPTY_AMOUNT_DRAFT, applied: EMPTY_AMOUNT_BOUNDS});
  const amountRange = expenseRange.scope === categoryScope ? expenseRange
    : {scope: categoryScope, draft: EMPTY_AMOUNT_DRAFT, applied: EMPTY_AMOUNT_BOUNDS};
  function changeAmountDraft(field: keyof ExpenseAmountDraft, value: string) {
    setExpenseRange({...amountRange, draft: {...amountRange.draft, [field]: value}, error: undefined});
  }
  function applyExpenseRange(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = readExpenseAmountBounds(amountRange.draft);
    if ('error' in result && result.error && result.field) {
      setExpenseRange({...amountRange, error: {message: result.error, field: result.field}});
      (result.field === 'minimum' ? minAmountInput : maxAmountInput).current?.focus();
    } else if (result.bounds) {
      setExpenseRange({...amountRange, applied: result.bounds, error: undefined});
    }
  }
  function clearExpenseRange() {
    setExpenseRange({scope: categoryScope, draft: EMPTY_AMOUNT_DRAFT, applied: EMPTY_AMOUNT_BOUNDS});
  }
  const expenseCards = React.useRef<HTMLDivElement>(null);
  const expenseSearchInput = React.useRef<HTMLInputElement>(null);
  const nextExpenseFocus = React.useRef<number | null>(null);
  const [expensePayerFilter, setExpensePayerFilter] = React.useState({scope: categoryScope, value: ''});
  const [expenseOrder, setExpenseOrder] = React.useState<{groupId: string; value: ExpenseSort}>({groupId: divvyId, value: 'original'});
  const [expenseCategoryFilter, setExpenseCategoryFilter] = React.useState({scope: categoryScope, value: ''});
  const { state: expenseResponse, reload: reloadExpenses } = useCollectionRead<Expense>(
    group && tab === 'expenses' && !expensesPeriodIssue ? `/api/groups/${encodeURIComponent(divvyId)}/expenses?${expensesParams}` : null,
    'expenses', undefined, { divvyId, reportSignedOut: true },
  );
  const expenseState = React.useMemo(() => expenseResponse.kind === 'ready' && !hasScopedExpenseRows(expenseResponse.rows, divvyId)
    ? {kind: 'error' as const} : expenseResponse, [expenseResponse, divvyId]);

  const [createOpen, setCreateOpen] = React.useState(false);
  const expenseSubmission = React.useRef(createMutationGate());
  const exportRequest = React.useRef<AbortController | null>(null);
  const [exportBusy, setExportBusy] = React.useState(false);
  const [exportNotice, setExportNotice] = React.useState('');
  const [exportError,setExportError]=React.useState<{message:string;kind?:'auth'|'limit'}|null>(null);

  React.useLayoutEffect(() => {
    setExportBusy(false);
    setExportNotice('');
    setExportError(null);
    return () => {
      exportRequest.current?.abort();
      exportRequest.current = null;
    };
  }, [exportKey]);

  function cancelCsv() {
    const request = exportRequest.current;
    if (!request) return;
    request.abort();
    exportRequest.current = null;
    setExportBusy(false);
    setExportNotice('Exportação cancelada.');
  }

  async function downloadCsv() {
    if (exportRequest.current) return;
    if (!exportHref || !downloadName) return;
    const controller = new AbortController();
    exportRequest.current = controller;
    setExportBusy(true);
    setExportNotice('');
    setExportError(null);
    try {
      const blob = await readGroupCsvDownload(exportHref, controller.signal);
      if (!blob || controller.signal.aborted) return;
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      try {
        link.href = url;
        link.download = downloadName;
        document.body.appendChild(link);
        link.click();
        setExportNotice('Download do CSV solicitado ao navegador.');
      } finally {
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        setExportError({message:error instanceof Error?error.message:'Não foi possível exportar as despesas.',
          kind:error instanceof GroupCsvDownloadError?error.kind:undefined});
      }
    } finally {
      if (exportRequest.current === controller) {
        exportRequest.current = null;
        setExportBusy(false);
      }
    }
  }

  React.useEffect(() => {
    if (searchParams.get('new') !== '1' || !group || loadingGroup) return;
    const params = new URLSearchParams(searchParams.toString());
    params.delete('new');
    if (!group.isarchived) setCreateOpen(true);
    router.replace(`${pathname}?${params}`, { scroll: false });
  }, [searchParams, group, loadingGroup, router, pathname]);

  function onTabChange(next:GroupTabKey) {
    if(next===tab)return;
    requestedTab.current=next;
    router.push(hrefFor(next),{scroll:false});
  }

  function hrefFor(next:GroupTabKey) {
    return groupSectionHref(divvyId,searchParams.toString(),next);
  }

  React.useEffect(() => {
    const controller = new AbortController();
    void readGroupOverview<Member>(divvyId, controller.signal).then(result => {
      if (result && !controller.signal.aborted) setOverview(result);
    });
    return () => controller.abort();
  }, [divvyId, attempt]);

  const groupName = (pick(group, 'name', 'title') as string) || 'Grupo';
  const description = pick(group, 'description', 'details');
  const groupDesc = typeof description === 'string' ? description.trim() : '';
  const createdAt = groupHeaderDate(pick(group, 'created_at', 'createdat'));
  const archivedHeader = Boolean(group?.isarchived);
  const recurringAllowed = !recurringRules || group?.is_fixed === true || fixedGroupType(group?.type);
  const knownNonfixed = recurringRules && group?.is_fixed === false && !fixedGroupType(group?.type);

  const emailByUserId = React.useMemo(() => {
    const m = new Map<string, string>();
    for (const x of members) {
      if (x.userid && x.email) m.set(x.userid, x.email);
    }
    return m;
  }, [members]);
  const expenseLoginHref = '/auth/login?redirect=' + encodeURIComponent(hrefFor('expenses'));
  const expenseQuery = expenseSearch.groupId === divvyId ? expenseSearch.text : '';
  const categoryOptions = React.useMemo(() => expenseState.kind === 'ready'
    ? listedExpenseCategoryOptions(expenseState.rows) : [], [expenseState]);
  const expenseCategory = expenseCategoryFilter.scope === categoryScope
    && categoryOptions.some(option => option.value === expenseCategoryFilter.value) ? expenseCategoryFilter.value : '';
  const payerOptions = React.useMemo(() => expenseState.kind === 'ready'
    ? listedExpensePayers(expenseState.rows, emailByUserId) : [], [expenseState, emailByUserId]);
  const expensePayer = expensePayerFilter.scope === categoryScope
    && payerOptions.some(option => option.value === expensePayerFilter.value) ? expensePayerFilter.value : '';
  const expenseOrdering = expenseOrder.groupId === divvyId ? expenseOrder.value : 'original';
  const lockFilter = expenseLock.scope === categoryScope ? expenseLock.value : 'all';
  const { minimum: minimumCents, maximum: maximumCents } = amountRange.applied;
  const usesAmountRange = minimumCents !== null || maximumCents !== null;
  const hasExpenseFilters = Boolean(expenseQuery.trim() || expenseCategory || expensePayer || lockFilter !== 'all' || usesAmountRange ||
    amountRange.draft.minimum || amountRange.draft.maximum);
  const { rows: matchingExpenses, subtotal: expenseSubtotal } = React.useMemo(() => expenseListView(
    expenseState.kind === 'ready'
      ? filterListedExpenseAmounts(lockedExpenseRows(
        filterListedExpenses(expenseState.rows, expenseQuery, emailByUserId, expenseCategory), lockFilter,
      ), {minimum: minimumCents, maximum: maximumCents}) : [],
    expensePayer, expenseOrdering,
  ), [expenseState, expenseQuery, emailByUserId, expenseCategory, expensePayer, expenseOrdering, lockFilter, minimumCents, maximumCents]);
  const expenseBreakdown = React.useMemo(() => expenseMonthlyBreakdown(matchingExpenses), [matchingExpenses]);
  const expenseWindowScope = JSON.stringify([categoryScope, expenseQuery, expenseCategory, expensePayer, expenseOrdering, lockFilter, minimumCents, maximumCents]);
  const visibleExpenseCards = expenseCardWindow(matchingExpenses, expenseWindowScope, expenseWindow);
  React.useEffect(() => {
    const index = nextExpenseFocus.current;
    if (index === null) return;
    nextExpenseFocus.current = null;
    (expenseCards.current?.children.item(index) as HTMLElement | null)?.focus();
  }, [expenseWindow]);


  if (departedGroup === divvyId) return <p role="status" className="p-6">Saída confirmada. Voltando à lista de grupos…</p>;
  return (
    <main className="max-w-6xl mx-auto p-6 space-y-6">
      <header className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-3">
            <Link className="text-sm underline text-gray-700" href="/groups">
              ← Voltar
            </Link>
            <span className="rounded bg-gray-100 px-2 py-1 text-xs font-mono text-gray-600">{divvyId}</span>
          </div>

          <div className="mt-2 flex flex-wrap items-start gap-2">
            <h1 className="min-w-0 break-words text-2xl font-bold text-gray-900">{groupName}</h1>
            {archivedHeader && <span className="rounded bg-amber-100 px-2 py-1 text-xs font-semibold text-amber-900">Arquivado</span>}
          </div>
          {groupDesc ? <p className="mt-1 whitespace-pre-line break-words text-sm text-gray-600">{groupDesc}</p> : null}
          {createdAt && <p className="mt-2 text-xs text-gray-600">Criado em {createdAt}</p>}
          {recurringRules && overview?.kind==='ready' && overview.canEditFixed && typeof group?.is_fixed==='boolean' && !archivedHeader &&
            <FixedGroupSetting divvyId={divvyId} initialFixed={group.is_fixed} groupType={group.type}
              onSaved={fixed=>setOverview(previous=>previous?.kind==='ready'?{...previous,group:{...previous.group,is_fixed:fixed}}:previous)} />}
          {recurringRules && overview?.kind==='ready' && overview.canClose && !archivedHeader &&
            <GroupClosureControls divvyId={divvyId} onClosed={()=>{
              setOverview(previous=>previous?.kind==='ready'?{...previous,group:{...previous.group,isarchived:true}}:previous);
              refreshOverview();
            }} />}
          {archivedHeader && (
            <div className="mt-3 max-w-xl rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
              <p id="archived-group-guidance">Não é possível cadastrar novas despesas enquanto o grupo estiver arquivado. Você ainda pode consultar o histórico, ver os saldos ou exportar o CSV.</p>
              {tab !== 'balances' && <button type="button" className="mt-1 underline" onClick={() => onTabChange('balances')}>Ver saldos</button>}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-end gap-2">
          <label className="text-sm font-medium">Escopo da exportação
            <select className="mt-1 block rounded border border-gray-300 bg-white px-2 py-2 text-sm"
              value={exportScope} disabled={exportBusy || loadingGroup || !group}
              onChange={event=>{const scope=event.currentTarget.value as GroupCsvScope;
                requestedExportDates.current=scope==='custom';setExportScope(scope);setExportNotice('');setExportError(null);}}>
              <option value="screen">Período da tela</option><option value="all">Todas as datas</option><option value="custom">Outro período</option>
            </select>
          </label>
          <button
            type="button"
            onClick={downloadCsv}
            aria-describedby={exportScopeId}
            disabled={exportBusy || loadingGroup || !group || !chosenPeriod}
            className="inline-flex items-center justify-center rounded-md border border-gray-300 bg-white px-3 py-2 text-sm hover:bg-gray-50 disabled:opacity-50"
          >
            {exportBusy ? 'Exportando…' : 'Exportar CSV'}
          </button>
          {exportBusy && <button type="button" className="rounded-md border px-3 py-2 text-sm" onClick={cancelCsv}>Cancelar exportação</button>}
          <button
            className="inline-flex items-center justify-center rounded-md bg-black px-3 py-2 text-sm text-white hover:opacity-90 disabled:opacity-50"
            type="button"
            disabled={!allowNew}
            aria-describedby={archivedHeader ? 'archived-group-guidance' : undefined}
            onClick={() => setCreateOpen(true)}
          >
            + Nova despesa
          </button>
        </div>
      </header>

      {group&&<div className="space-y-2 text-sm text-gray-600">
        {exportScope==='custom'&&<fieldset className="flex flex-wrap gap-3" disabled={exportBusy}>
          <legend className="font-medium">Datas só para o CSV</legend>
          <label>De <input aria-describedby={exportScopeId} ref={exportDatesRef} type="date" value={exportDates.from}
            onChange={event=>setExportDates({...exportDates,from:event.currentTarget.value})} className="rounded border p-2" /></label>
          <label>Até <input aria-describedby={exportScopeId} type="date" value={exportDates.to}
            onChange={event=>setExportDates({...exportDates,to:event.currentTarget.value})} className="rounded border p-2" /></label>
        </fieldset>}
        <p id={exportScopeId}>{(exportScope==='screen'?expensesPeriodIssue:null)??exportDateError??('CSV: '+expenseCsvPeriodLabel(chosenPeriod)+'.')} O arquivo inclui todas as despesas do intervalo, sem aplicar busca, categoria, pagador ou ordenação da tela.</p>
        {downloadName&&<details className="text-sm">
          <summary className="cursor-pointer underline">Ver nome do arquivo CSV</summary>
          <p className="break-all">{downloadName}</p>
        </details>}
      </div>}
      <p role="status" className="text-sm text-gray-600">{exportBusy ? 'Preparando o CSV…' : exportNotice}</p>
      {archivedHeader && knownNonfixed && <ClosedRecurrenceProjection key={divvyId} divvyId={divvyId} members={members}/>}
      {exportError&&<div className="space-y-2 text-sm">
        <p role="alert" className="text-red-700">{exportError.message}</p>
        {exportError.kind==='limit'&&<button type="button" className="rounded border px-3 py-2"
          onClick={()=>{
            if(exportScope==='custom') exportDatesRef.current?.focus();
            else {
              requestedExportDates.current=true;
              setExportScope('custom');
              setExportDates({from:chosenPeriod?.from??'',to:chosenPeriod?.to??''});
            }
          }}>Escolher um período menor para o CSV</button>}
        {exportError.kind==='auth'&&<Link className="underline" href={'/auth/login?redirect='+encodeURIComponent(hrefFor(tab))}>Entrar novamente para exportar</Link>}
      </div>}
      {loadingGroup ? (
        <div role="status" className="rounded-lg border border-gray-200 bg-white p-6 text-gray-600">Carregando dados do grupo…</div>
      ) : !group ? (
        <section className="space-y-3 rounded-lg border border-red-200 bg-red-50 p-6">
          <p role="alert" className="text-sm text-red-800">
            {overview?.kind === 'signed-out' ? 'Sua sessão expirou. Entre novamente para abrir o grupo.' :
              overview?.kind === 'unavailable' ? 'Grupo indisponível ou sem acesso para esta conta.' :
              'Não foi possível carregar o grupo.'}
          </p>
          {overview?.kind === 'signed-out' ? (
            <Link href={`/auth/login?redirect=${encodeURIComponent(pathname + (searchParams.size ? '?' + searchParams.toString() : ''))}`} className="underline">Entrar novamente</Link>
          ) : overview?.kind === 'error' ? (
            <button type="button" className="rounded-md border px-3 py-2" onClick={() => {
              setOverview(undefined);
              refreshOverview();
            }}>Tentar novamente</button>
          ) : null}
        </section>
      ) : null}

      {group ? <>
      <PeriodPicker />
      <GroupTabs value={tab} onChange={onTabChange} hrefFor={hrefFor} contentId={sectionId}
        onLinkNavigate={next=>{requestedTab.current=next;}} recurring={recurring} />
      <div id={sectionId} ref={sectionHeading} tabIndex={-1} role="region"
        aria-label={'Seção: '+GROUP_SECTIONS.find(section=>section.key===tab)?.label}
        className="scroll-mt-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2">

      {tab === 'expenses' ? (
        <section className="space-y-4 rounded-lg border border-gray-200 bg-white p-6">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-gray-900">Despesas</h2>
            <button className="border rounded px-3 py-1" onClick={reloadExpenses} type="button" disabled={Boolean(expensesPeriodIssue)||expenseState.kind === 'loading'||expenseState.kind === 'signed-out'||expenseState.kind === 'forbidden'}>
              Recarregar
            </button>
          </div>

          {expensesPeriodIssue ? (
            <p className="text-sm text-red-700">A lista não foi carregada para não mostrar despesas de outro intervalo. <a className="underline" href="#filtro-periodo">Corrigir o período</a>.</p>
          ) : expenseState.kind === 'loading' ? (
            <div role="status" className="text-sm text-gray-600">Carregando despesas…</div>
          ) : expenseState.kind === 'signed-out' ? (
            <div role="alert">Sua sessão terminou. <Link className="underline" href={expenseLoginHref}>Entrar novamente para ver as despesas</Link>.</div>
          ) : expenseState.kind === 'forbidden' ? (
            <div role="alert">Você não tem mais acesso às despesas deste grupo.</div>
          ) : expenseState.kind !== 'ready' ? (
            <div role="alert">Não foi possível carregar as despesas. Clique em Recarregar.</div>
          ) : expenseState.rows.length === 0 ? (
            <div className="text-sm text-gray-600">Nenhuma despesa no período.</div>
          ) : (
            <div className="space-y-3">
              <div className="space-y-1">
                <label className="block text-sm font-medium" htmlFor="expense-list-search">Buscar nas despesas exibidas</label>
                <div className="flex flex-wrap gap-2">
                  <input id="expense-list-search" ref={expenseSearchInput} type="search" autoComplete="off" value={expenseQuery}
                    aria-describedby="expense-list-search-help"
                    className="min-w-0 flex-1 rounded border border-gray-300 px-3 py-2 text-sm"
                    onChange={event => setExpenseSearch({groupId: divvyId, text: event.currentTarget.value})} />
                  {expenseQuery && <button type="button" className="rounded border px-3 py-2 text-sm"
                    onClick={() => {
                      setExpenseSearch({groupId: divvyId, text: ''});
                      expenseSearchInput.current?.focus();
                    }}>Limpar busca</button>}
                </div>
                <label htmlFor="expense-list-category" className="block text-sm font-medium">Categoria</label>
                <select id="expense-list-category" className="rounded border border-gray-300 bg-white px-3 py-2 text-sm"
                  value={expenseCategory} aria-describedby="expense-list-search-help"
                  onChange={event => setExpenseCategoryFilter({scope: categoryScope, value: event.currentTarget.value})}>
                  <option value="">Todas as categorias ({expenseState.rows.length})</option>
                  {categoryOptions.map(option => (
                    <option key={option.value} value={option.value}>{option.label} ({option.count})</option>
                  ))}
                </select>
                <div className="flex flex-wrap items-end gap-2">
                  <label className="block min-w-0 max-w-full text-sm font-medium">
                    Quem pagou
                    <select className="mt-1 block max-w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm"
                      value={expensePayer} aria-describedby="expense-list-search-help"
                      onChange={event => setExpensePayerFilter({scope: categoryScope, value: event.currentTarget.value})}>
                      <option value="">Todos os pagadores</option>
                      {payerOptions.map(option => (
                        <option key={option.value} value={option.value}>{option.label} ({option.count})</option>
                      ))}
                    </select>
                  </label>
                  <label className="block text-sm font-medium">
                    Bloqueio da despesa
                    <select className="mt-1 block rounded border border-gray-300 bg-white px-3 py-2 text-sm"
                      value={lockFilter} aria-describedby="expense-list-search-help"
                      onChange={event => setExpenseLock({scope: categoryScope, value: expenseLockFilter(event.currentTarget.value)})}>
                      <option value="all">Qualquer situação</option>
                      <option value="locked">Bloqueadas</option>
                      <option value="unlocked">Não bloqueadas</option>
                      <option value="unknown">Situação não informada</option>
                    </select>
                  </label>
                  <label className="block text-sm font-medium">
                    Ordenar despesas
                    <select className="mt-1 block rounded border border-gray-300 bg-white px-3 py-2 text-sm"
                      value={expenseOrdering} aria-describedby="expense-list-search-help"
                      onChange={event => setExpenseOrder({groupId: divvyId, value: expenseSort(event.currentTarget.value)})}>
                      <option value="original">Ordem original</option>
                      <option value="newest">Mais recentes primeiro</option>
                      <option value="oldest">Mais antigas primeiro</option>
                      <option value="highest">Maior valor primeiro</option>
                      <option value="lowest">Menor valor primeiro</option>
                    </select>
                  </label>
                  {hasExpenseFilters && <button type="button" className="rounded border px-3 py-2 text-sm"
                    onClick={() => {
                      setExpenseSearch({groupId: divvyId, text: ''});
                      setExpenseCategoryFilter({scope: categoryScope, value: ''});
                      setExpensePayerFilter({scope: categoryScope, value: ''});
                      setExpenseLock({scope: categoryScope, value: 'all'});
                      clearExpenseRange();
                      expenseSearchInput.current?.focus();
                    }}>Limpar filtros da lista</button>}
                </div>
                <form onSubmit={applyExpenseRange} className="space-y-2 rounded border border-gray-200 p-2 text-sm">
                  <fieldset className="flex flex-wrap items-end gap-2">
                    <legend className="font-medium">Faixa de valor</legend>
                    <label className="block">Valor mínimo (R$)
                      <input className="mt-1 block w-full max-w-40 rounded border px-3 py-2" ref={minAmountInput}
                        inputMode="decimal" autoComplete="off" placeholder="Ex.: 25,00"
                        aria-invalid={amountRange.error?.field === 'minimum'}
                        aria-describedby={expenseRangeId + '-help' + (amountRange.error?.field === 'minimum' ? ' ' + expenseRangeId + '-error' : '')}
                        value={amountRange.draft.minimum}
                        onChange={event => changeAmountDraft('minimum', event.currentTarget.value)} />
                    </label>
                    <label className="block">Valor máximo (R$)
                      <input className="mt-1 block w-full max-w-40 rounded border px-3 py-2" ref={maxAmountInput}
                        inputMode="decimal" autoComplete="off" placeholder="Ex.: 100,00"
                        aria-invalid={amountRange.error?.field === 'maximum'}
                        aria-describedby={expenseRangeId + '-help' + (amountRange.error?.field === 'maximum' ? ' ' + expenseRangeId + '-error' : '')}
                        value={amountRange.draft.maximum}
                        onChange={event => changeAmountDraft('maximum', event.currentTarget.value)} />
                    </label>
                    <button type="submit" className="rounded border px-3 py-2">Aplicar faixa</button>
                    {usesAmountRange && <button type="button" className="rounded border px-3 py-2" onClick={() => {
                      clearExpenseRange();
                      minAmountInput.current?.focus();
                    }}>Remover faixa</button>}
                  </fieldset>
                  <p id={expenseRangeId + '-help'} className="text-xs text-gray-600">
                    Preencha um ou ambos os limites. Os limites são inclusivos; despesas sem valor válido não entram na faixa.
                  </p>
                  {amountRange.error && <p id={expenseRangeId + '-error'} role="alert" className="text-red-700">
                    {amountRange.error.message} A faixa aplicada não mudou.
                  </p>}
                  {usesAmountRange && <p role="status">
                    Faixa aplicada: {minimumCents === null ? 'até ' + formatExpenseAmount(maximumCents!)
                      : maximumCents === null ? 'a partir de ' + formatExpenseAmount(minimumCents)
                      : formatExpenseAmount(minimumCents) + ' a ' + formatExpenseAmount(maximumCents)}.
                  </p>}
                </form>
                <p id="expense-list-search-help" className="text-xs text-gray-600">
                  Os filtros e a ordem valem só nesta lista. O período selecionado e o CSV não mudam.
                </p>
                <div role="status" className="rounded border border-gray-200 bg-gray-50 p-2 text-sm text-gray-700">
                  {matchingExpenses.length === 0 ? 'Nenhuma das despesas exibidas corresponde aos filtros.' : <>
                    <p>{matchingExpenses.length} de {expenseState.rows.length} despesas carregadas na lista.</p>
                    <p><strong>Total dos resultados:</strong> {expenseSubtotal === null
                      ? 'Indisponível para esta lista.' : formatExpenseAmount(expenseSubtotal)}</p>
                  </>}
                </div>
                {!!expenseBreakdown.length && <details className="rounded border border-gray-200 p-2 text-sm">
                  <summary className="cursor-pointer font-medium">Totais dos resultados por mês</summary>
                  <p className="mt-2 text-gray-600">Inclui todos os resultados dos filtros, mesmo os cartões ainda não exibidos. O mês usa a data registrada na despesa.</p>
                  <dl className="mt-2 space-y-2">
                    {expenseBreakdown.map(month => <div key={month.month || 'unknown'} className="flex flex-wrap justify-between gap-x-4">
                      <dt>{month.label} · {month.count} {month.count === 1 ? 'despesa' : 'despesas'}</dt>
                      <dd>{month.cents === null ? 'Total indisponível' : formatExpenseAmount(month.cents)}</dd>
                    </div>)}
                  </dl>
                </details>}
              </div>
              <div ref={expenseCards} className="space-y-3">
              {visibleExpenseCards.rows.map((e) => {
                const amount = displayedExpenseAmount(e.amount);
                const category = displayedExpenseCategory(e.category);
                return (
                <article key={e.id} tabIndex={-1} className="border rounded p-3 focus-visible:ring-2 focus-visible:ring-gray-600">
                  <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-medium whitespace-pre-wrap [overflow-wrap:anywhere]">{e.description || 'Sem descrição'}</div>
                    <div className="text-xs text-gray-500">
                      {displayedExpenseDate(e.date)}
                      {category ? ` • ${category}` : ''}
                      {listExpenseLock(e.locked) === 'locked' ? ' • bloqueada' : listExpenseLock(e.locked) === 'unknown' ? ' • bloqueio não informado' : ''}
                    </div>
                    {e.paidByUserId ? (
                      <div className="text-xs text-gray-500">
                        Pagou: {displayedExpensePayer(e.paidByUserId, emailByUserId)}
                      </div>
                    ) : null}
                  </div>
                  <div className="shrink-0 font-semibold">
                    {amount?.label ?? 'Valor indisponível'}
                  </div>
                  </div>
                  <ExpenseSplitDetails groupId={divvyId} expenseId={e.id} expectedCents={amount?.cents ?? null} names={emailByUserId}
                    viewerId={overview?.kind === 'ready' ? overview.userId : undefined} loginHref={expenseLoginHref} />
                  <ExpenseAttachments key={JSON.stringify([divvyId, e.id])} divvyId={divvyId} expenseId={e.id}
                    canManage={process.env.NEXT_PUBLIC_DIVVY_ATTACHMENT_MUTATIONS_ENABLED==='1' && overview?.kind==='ready' && overview.canClose===true && group?.isarchived===false && e.locked===false} />
                </article>
                );
              })}
              </div>
              {(visibleExpenseCards.remaining > 0 || visibleExpenseCards.rows.length > EXPENSE_CARD_BATCH) && (
                <p className="text-sm text-gray-600" role="status">
                  {visibleExpenseCards.rows.length} de {matchingExpenses.length} cartões exibidos.
                </p>
              )}
              {visibleExpenseCards.remaining > 0 && <button type="button" className="rounded border px-3 py-2 text-sm"
                onClick={() => {
                  nextExpenseFocus.current = visibleExpenseCards.rows.length;
                  setExpenseWindow({scope: expenseWindowScope, limit: visibleExpenseCards.nextLimit});
                }}>Mostrar mais despesas ({Math.min(EXPENSE_CARD_BATCH, visibleExpenseCards.remaining)})</button>}
            </div>
          )}

        </section>
      ) : null}

      {tab === 'recurring' && recurring ? (
        <div className="mt-4"><RecurringPanel key={divvyId} divvyId={divvyId} members={members} archived={Boolean(group?.isarchived)} eligible={recurringAllowed} /></div>
      ) : null}

      {tab === 'categories' ? (
        <section className="rounded-lg border border-gray-200 bg-white p-6">
          <CategoriesPanel key={divvyId} divvyId={divvyId} />
        </section>
      ) : null}

      {tab === 'balances' ? (
        <section className="rounded-lg border border-gray-200 bg-white p-6">
          <BalancesPanel divvyId={divvyId} />
        </section>
      ) : null}

      {tab === 'payments' ? (
        <section className="rounded-lg border border-gray-200 bg-white p-6">
          {settlementLedger
            ? <SettlementPaymentsPanel key={divvyId} divvyId={divvyId} members={members} archived={Boolean(group?.isarchived)} />
            : <p role="status" className="text-sm text-gray-600 dark:text-gray-400">O registro de acertos está desativado neste ambiente.</p>}
        </section>
      ) : null}

      {tab === 'members' ? (
        <section className="space-y-6 rounded-lg border border-gray-200 bg-white p-6">
          {overview?.kind === 'ready' && group && overview.userId &&
            <GroupDeparture key={divvyId + ':' + overview.userId} divvyId={divvyId} userId={overview.userId}
              member={departureRole(group, members, overview.userId) === 'member'}
              onLeft={() => {
                exportRequest.current?.abort();
                setDepartedGroup(divvyId);
                setOverview(undefined);
                window.location.replace('/groups');
              }} />}
          <MembersPanel divvyId={divvyId} />
          <RemovalRequestsPanel divvyId={divvyId} />
        </section>
      ) : null}

      {tab === 'invites' ? (
        <section className="rounded-lg border border-gray-200 bg-white p-6">
          <InvitesPanel key={divvyId} divvyId={divvyId} groupName={groupName} />
        </section>
      ) : null}

      {tab === 'requests' ? (
        <section className="rounded-lg border border-gray-200 bg-white p-6">
          <RequestsPanel divvyId={divvyId} members={members} />
        </section>
      ) : null}

      {tab === 'periods' ? (
        <section className="rounded-lg border border-gray-200 bg-white p-6">
          <PeriodsPanel key={divvyId} divvyId={divvyId} />
        </section>
      ) : null}

      </div>
      <Modal isOpen={createOpen && allowNew} onClose={() => { if (!expenseSubmission.current.busy) setCreateOpen(false); }} title="Nova despesa">
        <ExpenseForm
          submissionGate={expenseSubmission.current}
          divvyId={divvyId}
          members={(members as any) ?? []}
          onCancel={() => setCreateOpen(false)}
          onReview={() => {
            setCreateOpen(false);
            reloadExpenses();
            const params = new URLSearchParams(searchParams.toString());
            params.set('tab', 'expenses');
            params.delete('from');
            params.delete('to');
            router.replace(`${pathname}?${params.toString()}`);
          }}
          onSuccess={() => {
            setCreateOpen(false);
            reloadExpenses();
          }}
        />
      </Modal>
      </> : null}
    </main>
  );
}
