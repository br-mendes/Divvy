'use client';

import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { formatDebtCents } from '@/lib/dashboardMonthlyObligations';
import { nextRecurrenceLabel, recurringListingPresentation } from '@/lib/recurrencePresentation';
import { recurringParticipantDetails } from '@/lib/recurrenceDetailView';
import { financialActionsBlocked } from '@/lib/financialPanelState';
import { createMutationGate } from '@/lib/mutationGate';
import { frequencies, recurringCategories, parseSchedule } from '@/lib/recurrence';
import { addMatchingRecurringParticipants, eligibleSelectedParticipants, participantLimit } from '@/lib/recurringParticipants';
import { recurringCategory, recurringView, sortRecurringSchedules, type RecurringSort, type RecurringView } from '@/lib/recurringScheduleFilter';
import { recurringLaunchMatches } from '@/lib/recurringLaunchReview';
import { recurringReceipt, type RecurringAction } from '@/lib/recurringReceipt';
import { readRecurringListing, type ListedSchedule } from '@/lib/recurringListing';

import { hundredths } from '@/lib/splits';
import { recurringSplitPreview, recurringTextQuery } from '@/lib/recurringQueries';

type Member = { userid: string; email: string | null };
const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const display = (date: string) => date.split('-').reverse().join('/');
const views: Record<RecurringView,string> = {
  all:'Todas', due:'Prontas para lançar', overdue:'Vencidas', today:'Vencem hoje',
  upcoming:'Com vencimento futuro', paused:'Pausadas',
};
const categoryNames = new Map(Object.entries(recurringCategories));
const categoryName = (category: string) => categoryNames.get(category) ?? (category || 'Sem categoria');
const field = 'w-full rounded border border-gray-300 bg-white px-3 py-2 text-gray-900';
const button = 'rounded border border-gray-300 px-3 py-2 text-sm disabled:opacity-50';

type RecurringProps = {
  divvyId: string; members: Member[]; archived: boolean; eligible?: boolean;
};
export function RecurringPanel({ divvyId, members, archived, eligible: groupEligible = true }: RecurringProps) {
  const endpoint = '/api/groups/' + divvyId + '/expenses/recurring';
  const [schedules, setSchedules] = useState<ListedSchedule[] | null>(null);
  const [today, setToday] = useState('');
  const [truncated, setTruncated] = useState(false);
  const [error, setError] = useState('');
  const [loadError, setLoadError] = useState('');
  const [loading, setLoading] = useState(true);
  const mutation = useRef(createMutationGate());
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [scheduleQuery, setScheduleQuery] = useState('');
  const [participantQuery, setParticipantQuery] = useState('');
  const [amount, setAmount] = useState('');
  const scheduleSearchId = useId();
  const scheduleSearch = useRef<HTMLInputElement>(null);
  const participantSearchId = useId();
  const amountPreviewId = useId();
  const [launchReview,setLaunchReview]=useState<ListedSchedule|null>(null);
  const launchReviewId=useId();
  const launchHeading=useRef<HTMLHeadingElement>(null);
  const panelHeading=useRef<HTMLHeadingElement>(null);
  const launchTrigger=useRef<HTMLButtonElement|null>(null);
  const [restoreLaunchFocus,setRestoreLaunchFocus]=useState(false);
  const [order, setOrder] = useState<RecurringSort>('date');
  const [view, setView] = useState<RecurringView>('all');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set());
  const eligible = [...new Map(members.map(member => [member.userid,member])).values()];
  const eligibleIds = eligible.map(member => member.userid);
  const participants = eligibleSelectedParticipants(eligibleIds, selected);
  const participantLabels = new Map(eligible.map((member, i) => [member.userid, member.email || 'Integrante ' + (i + 1)]));
  const displayedParticipants = recurringTextQuery(eligible, participantQuery, member => participantLabels.get(member.userid) ?? '');
  const matchingIds = new Set(displayedParticipants.map(member => member.userid));
  const selectedCountInSearch = participants.filter(id => matchingIds.has(id)).length;
  const cents = hundredths(amount);
  const preview = recurringSplitPreview(cents, participants.length);
  const [refresh, setRefresh] = useState(0);
  const writingBlocked = uncertain || financialActionsBlocked({ archived, busy, loading, loadError });

  function reload() {
    setLoading(true);
    setLoadError('');
    setRefresh(value => value + 1);
  }

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setLoadError('');
    fetch(endpoint, { cache: 'no-store', signal: controller.signal }).then(async r => {
      const data = await r.json().catch(() => null);
      if (controller.signal.aborted) return;
      if (!r.ok) {
        throw new Error(typeof data?.message === 'string' && data.message.trim()
          ? data.message : 'Não foi possível carregar a lista.');
      }
      const listing = readRecurringListing(data);
      if (!listing) throw new Error('A lista de recorrências veio incompleta.');
      setSchedules(listing.schedules);
      setToday(listing.today);
      setTruncated(listing.truncated);
    }).catch(e => {
      if (!controller.signal.aborted) setLoadError(e instanceof Error ? e.message : 'Não foi possível carregar a lista.');
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [endpoint, refresh]);

  useEffect(()=>{ if (launchReview) launchHeading.current?.focus(); },[launchReview]);
  useEffect(()=>{
    if (restoreLaunchFocus && !launchReview && !loading && !busy) {
      const trigger=launchTrigger.current;
      if (trigger?.isConnected && !trigger.disabled) trigger.focus();
      else panelHeading.current?.focus();
      setRestoreLaunchFocus(false);
    }
  },[restoreLaunchFocus,launchReview,loading,busy]);

  function beginLaunchReview(schedule: ListedSchedule, source: HTMLButtonElement) {
    if (writingBlocked || !groupEligible || !recurringLaunchMatches(schedule,schedule,today)) return;
    launchTrigger.current=source;
    setLaunchReview({...schedule,participant_ids:[...schedule.participant_ids]});
  }

  function clearLaunchReview() {
    setLaunchReview(null);
    setRestoreLaunchFocus(true);
  }

  async function confirmLaunch() {
    if (!launchReview || writingBlocked || !groupEligible ||
        !recurringLaunchMatches(launchReview,schedules?.find(schedule=>schedule.id===launchReview.id),today)) return;
    const {id,next_on:due}=launchReview;
    clearLaunchReview();
    await act('POST',{action:'generate',id,due},{type:'generate',group:divvyId,due},'Despesa do vencimento lançada.');
  }

  async function act(method: 'POST' | 'PATCH', payload: Record<string, unknown>, expected: RecurringAction, success: string) {
    if (writingBlocked || (!groupEligible && (method==='POST' || payload.active===true))) return false;
    const finish = mutation.current.begin();
    if (!finish) return false;
    setBusy(true);
    setError('');
    setNotice('');
    const unconfirmed = () => {
      setUncertain(true);
      setError('Não foi possível confirmar a operação. Confira a lista e as despesas do grupo antes de tentar novamente.');
      return false;
    };
    try {
      const response = await fetch(endpoint, {
        method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
      });
      const result = recurringReceipt(response.status, await response.json().catch(() => null), expected);
      if (result.kind === 'uncertain') return unconfirmed();
      if (result.kind === 'rejected') { setError(result.message); return false; }
      setNotice(success);
      return true;
    } catch {
      return unconfirmed();
    } finally {
      reload();
      finish();
      setBusy(false);
    }
  }
  async function create(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    const payload = {
      action: 'create', description: data.get('description'), amount: data.get('amount'),
      startOn: data.get('startOn'), frequency: data.get('frequency'), every: data.get('every'),
      category: data.get('category'), participants,
    };
    const parsed = parseSchedule(payload);
    if (!parsed) { setError('Confira o valor, a data e os participantes do rateio.'); return; }
    const ok = await act('POST', payload, {
      type: 'create', description: parsed.description, category: parsed.category,
      frequency: parsed.frequency, every: parsed.every, amountCents: parsed.amount_cents,
      startOn: parsed.start_on, participants: parsed.participant_ids,
    }, 'Recorrência cadastrada.');
    if (ok) { form.reset(); setSelected(new Set()); setAmount(''); setParticipantQuery(''); }
  }
  const listingPresentation = recurringListingPresentation(schedules?.length, loading, loadError);
  const listedCategories = [...new Set(schedules?.map(row => row.category).filter(Boolean))];
  // Preserve the filter through a reload even if its last matching rule disappeared.
  if (categoryFilter && !listedCategories.includes(categoryFilter)) listedCategories.push(categoryFilter);
  listedCategories.sort((a, b) => categoryName(a).localeCompare(categoryName(b), 'pt-BR'));
  const hasFilters = scheduleQuery.length > 0 || view !== 'all' || Boolean(categoryFilter);
  const visible = listingPresentation.rows && schedules
    ? sortRecurringSchedules(recurringTextQuery(recurringCategory(recurringView(schedules, view, today), categoryFilter),
        scheduleQuery, row => row.description + ' ' + categoryName(row.category)), order)
    : [];
  const launchStillMatches=!!launchReview &&
    recurringLaunchMatches(launchReview,schedules?.find(schedule=>schedule.id===launchReview.id),today);
  return (
    <section aria-labelledby="recurring-title" className="space-y-5">
      <div>
        <h2 ref={panelHeading} tabIndex={-1} id="recurring-title" className="text-lg font-semibold">Despesas recorrentes</h2>
        <p className="text-sm text-gray-600">
          Cada regra pertence a quem a cadastrou. Confirme o lançamento quando vencer; o rateio é igual entre os participantes escolhidos.
        </p>
      </div>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {uncertain && !loading && !loadError && <button type="button" className={button}
        onClick={() => { setUncertain(false); setError(''); }}>Já conferi a lista</button>}
      {notice && <p role="status" className="text-sm text-green-700">{notice}</p>}
      {loading && <p role="status">Carregando recorrências…</p>}
      {loadError && <p role="alert" className="text-sm text-red-700">{loadError} {archived ? 'Atualize a lista para tentar novamente.' : 'Atualize a lista para voltar a editar.'}</p>}
      {listingPresentation.stale && <p role="status" className="text-sm text-gray-600">Exibindo a última lista conferida. Os dados podem estar desatualizados e nenhuma alteração será permitida até atualizar.</p>}
      {(schedules !== null || loadError) && <button type="button" className={button} disabled={busy || loading} onClick={reload}>
        {loadError ? 'Tentar carregar recorrências novamente' : 'Atualizar lista de recorrências'}
      </button>}
      {launchReview && <section aria-labelledby={launchReviewId} className="space-y-2 rounded border border-amber-400 p-4"
        onKeyDown={event => {
          if (event.key !== 'Escape') return;
          event.preventDefault();
          clearLaunchReview();
        }}>
        <h3 id={launchReviewId} tabIndex={-1} ref={launchHeading} className="font-semibold">Revisar lançamento da recorrência</h3>
        <p className="break-words text-sm">{launchReview.description} · {formatDebtCents(launchReview.amount_cents)} · <time dateTime={launchReview.next_on}>{display(launchReview.next_on)}</time></p>
        <p className="text-sm">Será registrada uma despesa deste vencimento, com rateio igual entre {launchReview.participant_ids.length} {launchReview.participant_ids.length===1?'participante':'participantes'}. Nenhum dinheiro será enviado.</p>
        {!loading && !loadError && (!launchStillMatches || archived || !groupEligible) &&
          <p role="alert" className="text-sm">O vencimento, a regra ou a disponibilidade mudou. Feche a revisão e confira a lista antes de tentar novamente.</p>}
        <div className="flex flex-wrap gap-2">
          <button type="button" className={button} onClick={clearLaunchReview}>Voltar sem lançar</button>
          <button type="button" className={button} disabled={writingBlocked || !groupEligible || !launchStillMatches}
            onClick={()=>void confirmLaunch()}>Confirmar lançamento</button>
        </div>
      </section>}
      {archived && <p className="text-sm">Grupo arquivado. Não é possível criar ou lançar recorrências.</p>}
      {!groupEligible && !archived && <p className="text-sm">Somente grupos fixos ou residenciais permitem criar, reativar e lançar recorrências. Regras antigas continuam disponíveis para consulta ou pausa.</p>}
      {today && groupEligible && !archived && (
        <form onSubmit={create} className="rounded-lg border border-gray-200 p-4">
          <fieldset disabled={writingBlocked || !!launchReview} className="space-y-3">
            <legend className="font-semibold">Nova recorrência</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              <label>Descrição<input className={field} name="description" maxLength={200} required /></label>
              <label>Valor em reais
                <input className={field} name="amount" inputMode="decimal" placeholder="Ex.: 59,90"
                  value={amount} onChange={event => setAmount(event.currentTarget.value)} aria-describedby={amountPreviewId} required />
              </label>
              <label>Categoria
                <select className={field} name="category" defaultValue="other">
                  {Object.entries(recurringCategories).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                </select>
              </label>
              <label>Primeiro vencimento<input className={field} type="date" name="startOn" min={today} defaultValue={today} required /></label>
              <label>Repetir a cada<input className={field} type="number" name="every" min={1} max={52} defaultValue={1} required /></label>
              <label>Frequência<select className={field} name="frequency" defaultValue="monthly">
                {Object.entries(frequencies).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </select></label>
            </div>
            <fieldset className="space-y-1">
              <legend className="font-medium">Participantes do rateio</legend>
              {eligible.length > 1 && <div className="space-y-1">
                <label htmlFor={participantSearchId} className="block text-sm font-medium">Buscar participantes</label>
                <div className="flex flex-wrap gap-2">
                  <input id={participantSearchId} className={field+' min-w-0 flex-1'} type="search" value={participantQuery}
                    onChange={event=>setParticipantQuery(event.currentTarget.value)} />
                  {participantQuery && <button type="button" className={button} onClick={()=>setParticipantQuery('')}>Limpar busca de participantes</button>}
                </div>
                {participantQuery.trim() && <p className="text-xs text-gray-600">A busca não altera a seleção. “Selecionar todos” inclui os participantes ocultos.</p>}
              </div>}
              {eligible.length > 0 && <div className="flex flex-wrap gap-2">
                {eligible.length <= participantLimit && <button type="button" className={button}
                  disabled={participants.length === eligible.length} onClick={() => setSelected(new Set(eligibleIds))}>Selecionar todos</button>}
                {!!participantQuery.trim() && !!matchingIds.size && <button type="button" className={button}
                  disabled={selectedCountInSearch === matchingIds.size || participants.length >= participantLimit}
                  onClick={() => setSelected(previous => addMatchingRecurringParticipants(eligibleIds, previous, matchingIds))}>Adicionar resultados da busca</button>}
                <button type="button" className={button} disabled={!participants.length} onClick={() => setSelected(new Set())}>Limpar seleção</button>
              </div>}
              <p role="status" className="text-sm text-gray-600">{participants.length} de {eligible.length} participantes selecionados.
                {eligible.length > participantLimit ? ' Selecione até 100 integrantes.' : ''}</p>
              {eligible.length > 0 && displayedParticipants.length === 0 && <p className="text-sm">Nenhum participante corresponde à busca.</p>}
              {displayedParticipants.map(member => <label key={member.userid} className="flex gap-2 break-all">
                <input type="checkbox" checked={participants.includes(member.userid)}
                  disabled={participants.length >= participantLimit && !participants.includes(member.userid)}
                  onChange={event => {
                    const checked = event.currentTarget.checked;
                    setSelected(previous => {
                      const next = new Set(eligibleSelectedParticipants(eligibleIds, previous));
                      if (checked && next.size < participantLimit) next.add(member.userid);
                      if (!checked) next.delete(member.userid);
                      return next;
                    });
                  }} />
                {participantLabels.get(member.userid)}
              </label>)}
            </fieldset>
            {eligible.length === 0 && <p className="text-sm">Não há participantes disponíveis.</p>}
            <p id={amountPreviewId} role="status" className="text-sm text-gray-700">
              {preview ? (preview.extra === 0
                ? 'Prévia do rateio: '+money.format(preview.base/100)+' por pessoa.'
                : 'Prévia do rateio: '+preview.baseCount+' × '+money.format(preview.base/100)+' e '+preview.extra+' × '+money.format((preview.base+1)/100)+'.')
                : 'Informe um valor válido e escolha os participantes para ver a prévia do rateio.'}
            </p>
            <button type="submit" disabled={participants.length === 0} className={button + ' bg-black text-white'}>Cadastrar</button>
          </fieldset>
        </form>
      )}
      {listingPresentation.empty && <p className="text-sm">Nenhuma recorrência cadastrada por você neste grupo.</p>}
      {listingPresentation.rows && <div className="space-y-2">
        <label htmlFor={scheduleSearchId} className="block text-sm font-medium">Buscar recorrências</label>
        <div className="flex max-w-md flex-wrap gap-2">
          <input ref={scheduleSearch} id={scheduleSearchId} className={field+' min-w-0 flex-1'} type="search" value={scheduleQuery}
            onChange={event=>setScheduleQuery(event.currentTarget.value)} placeholder="Descrição ou categoria" />
          {scheduleQuery && <button type="button" className={button} onClick={()=>setScheduleQuery('')}>Limpar busca de recorrências</button>}
        </div>
        <label className="block max-w-xs text-sm font-medium">Filtrar recorrências
          <select className={field} value={view} disabled={busy} onChange={event => setView(event.target.value as RecurringView)}>
            {Object.entries(views).map(([key,label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
        <label className="block max-w-xs text-sm font-medium">Filtrar por categoria
          <select className={field} value={categoryFilter} onChange={event => setCategoryFilter(event.currentTarget.value)}>
            <option value="">Todas as categorias</option>
            {listedCategories.map(category => <option key={category} value={category}>{categoryName(category)}</option>)}
          </select>
        </label>
        <label className="block max-w-xs text-sm font-medium">Ordenar recorrências
          <select className={field} value={order} onChange={event => setOrder(event.currentTarget.value as RecurringSort)}>
            <option value="date">Data de referência (mais antiga primeiro)</option>
            <option value="description">Descrição (A–Z)</option>
            <option value="amount">Valor (maior primeiro)</option>
          </select>
        </label>
        {hasFilters && <button type="button" className={button} onClick={() => {
          setScheduleQuery('');
          setView('all');
          setCategoryFilter('');
          scheduleSearch.current?.focus();
        }}>Limpar busca e filtros</button>}
        <p role="status" className="text-sm text-gray-600">{visible.length
          ? `${visible.length} de ${schedules!.length} recorrências carregadas.`
          : 'Nenhuma das recorrências carregadas corresponde à busca e aos filtros.'}</p>
      </div>}
      {listingPresentation.rows && truncated && <p className="text-sm">O filtro considera apenas as primeiras 100 recorrências carregadas.</p>}
      {visible.map(s => {
        const details = recurringParticipantDetails(s.participant_ids, participantLabels);
        return <article className="space-y-2 rounded-lg border border-gray-200 p-4" key={s.id}>
          <h3 className="font-semibold break-words">{s.description}</h3>
          <p className="text-sm break-words">Categoria: {categoryName(s.category)}</p>
          <p className="text-sm">Valor por vencimento: <strong>{formatDebtCents(s.amount_cents)}</strong>. O valor só entra no saldo após o lançamento.</p>
          <p className="text-sm">Data de referência: <time dateTime={s.next_on}>{display(s.next_on)}</time> · {nextRecurrenceLabel(s, today, { archived, groupEligible })}</p>
          <p className="text-sm">A cada {s.every} {frequencies[s.frequency]?.toLowerCase()} · {s.participant_ids.length} no rateio</p>
          <details className="rounded border p-2 text-sm">
            <summary className="cursor-pointer">Ver participantes do rateio</summary>
            {details.known.length>0 && <ul className="mt-2 space-y-1">{details.known.map(person=><li key={person.id} className="break-words">{person.label}</li>)}</ul>}
            {details.unavailable>0 && <p className="mt-2 text-gray-600">{details.unavailable === 1 ? '1 participante não consta na lista atual de integrantes.'
              : details.unavailable+' participantes não constam na lista atual de integrantes.'}</p>}
          </details>
          <div className="flex flex-wrap gap-2">
            {s.active && <button type="button" className={button} disabled={writingBlocked || !groupEligible || !today || s.next_on > today || !!launchReview}
              onClick={event=>beginLaunchReview(s,event.currentTarget)}>Lançar vencimento</button>}
            <button type="button" className={button} disabled={writingBlocked || !!launchReview || (!groupEligible && !s.active)}
              onClick={() => void act('PATCH', { id: s.id, active: !s.active }, { type: 'toggle', id: s.id, active: !s.active },
                s.active ? 'Recorrência pausada.' : 'Recorrência reativada.')}>{s.active ? 'Pausar' : 'Reativar'}</button>
          </div>
        </article>;
      })}
    </section>
  );
}
