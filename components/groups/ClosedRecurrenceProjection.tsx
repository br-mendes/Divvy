'use client';

import Link from 'next/link';
import { useEffect,useId,useState } from 'react';
import { dashboardMonthLabel,formatDebtCents } from '@/lib/dashboardMonthlyObligations';
import { recurrenceProjection } from '@/lib/recurrenceProjection';
import { recurrenceMonthView,recurrenceProjectionReadState,setRecurrenceMonthsOpen,visibleProjectionAmount } from '@/lib/recurrenceDetailView';
import { monthlyRecurrenceBreakdown } from '@/lib/recurrencePresentation';

type Rows=NonNullable<ReturnType<typeof recurrenceProjection>>;
type State={kind:'loading'|ReturnType<typeof recurrenceProjectionReadState>}|{kind:'ready';rows:Rows};
type Props={divvyId:string;members:{userid:string;email?:string|null}[]};

export function ClosedRecurrenceProjection({divvyId,members}:Props) {
  const [state,setState]=useState<State>({kind:'loading'});
  const [retry,setRetry]=useState(0);
  const [memberFilter,setMemberFilter]=useState('');
  const filterId=useId();
  const monthId=useId();
  const [monthFilter,setMonthFilter]=useState('');
  const [openMonths,setOpenMonths]=useState<ReadonlySet<string>>(()=>new Set());
  useEffect(()=>{
    const controller=new AbortController();
    void fetch('/api/groups/'+encodeURIComponent(divvyId)+'/recurrence-projection',{cache:'no-store',signal:controller.signal})
      .then(async r=>{
        if (controller.signal.aborted) return;
        if (!r.ok) {
          setState({kind:recurrenceProjectionReadState(r.status)});
          return;
        }
        const v=await r.json().catch(()=>null);
        if (v?.ok!==true||!Array.isArray(v.rows)) throw Error('Not available');
        const rows=recurrenceProjection(v.rows.map((row:Record<string,unknown>)=>({month:row?.month,member_id:row?.memberId,amount_cents:row?.cents})));
        if (!rows) throw Error('Incomplete');
        if (!controller.signal.aborted) setState({kind:'ready',rows});
      }).catch(()=>{if (!controller.signal.aborted) setState({kind:'error'});});
    return ()=>controller.abort();
  },[divvyId,retry]);
  const names=new Map(members.map((member,i)=>[member.userid,member.email||'Integrante '+(i+1)]));
  const selectedMember=names.has(memberFilter)?memberFilter:'';
  const verified=state.kind==='ready'&&state.rows.every(row=>names.has(row.memberId));
  const breakdown=monthlyRecurrenceBreakdown(verified?state.rows:[],selectedMember);
  const knownMonths=verified ? [...new Set(state.rows.map(row=>row.month))] : [];
  const selectedMonth = knownMonths.includes(monthFilter) ? monthFilter : '';
  const displayedMonths = recurrenceMonthView(breakdown.months, selectedMonth);
  const displayedKeys=displayedMonths.map(({month})=>month);
  function reload() {
    setState({kind:'loading'});
    setRetry(n=>n+1);
  }
  return <section className="my-4 space-y-3 rounded border p-4" aria-label="Previsão de recorrências após encerramento">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="font-semibold">Previsão das próximas recorrências</h2>
      {verified&&<button type="button" className="rounded border px-3 py-2 text-sm" onClick={reload}>Atualizar previsão</button>}
    </div>
    <p className="text-sm text-gray-600">Estimativa por membro, do mês de referência do fechamento aos 11 meses seguintes. Não cria despesas nem altera saldos.</p>
    {state.kind==='loading'&&<p role="status">Carregando previsão…</p>}
    {state.kind==='session'&&<div className="space-y-2">
      <p role="alert">Sua sessão terminou. Entre novamente para consultar a previsão.</p>
      <Link className="underline" href={'/auth/login?redirect='+encodeURIComponent('/groups/'+encodeURIComponent(divvyId))}>Entrar novamente para ver a previsão</Link>
    </div>}
    {state.kind==='forbidden'&&<p role="alert">Sua conta não tem acesso à previsão deste grupo.</p>}
    {state.kind==='unavailable'&&<p role="alert">A previsão de recorrências não está disponível para este grupo.</p>}
    {(state.kind==='error' ||state.kind==='ready'&&!verified)&&<div className="space-y-2">
      <p role="alert">Não foi possível conferir a previsão completa.</p>
      <button type="button" className="rounded border px-3 py-2 text-sm" onClick={reload}>Tentar novamente</button>
    </div>}
    {verified&&state.rows.length===0&&<p role="status">Nenhuma recorrência prevista neste intervalo.</p>}
    {verified&&state.rows.length>0&&<>
      <h3 className="font-medium">Total por membro no intervalo</h3>
      <ul className="space-y-1 text-sm">{[...names].map(([id,name])=><li key={id} className="break-words">{name}: {formatDebtCents(breakdown.totals.get(id)??0)}</li>)}</ul>
      <h3 className="font-medium">Previsão mês a mês</h3>
      <div>
        <label htmlFor={filterId} className="block text-sm font-medium">Filtrar previsão mensal por integrante</label>
        <select id={filterId} className="mt-1 w-full max-w-xs rounded border bg-white p-2 text-sm" value={selectedMember}
          onChange={event=>setMemberFilter(event.currentTarget.value)}>
          <option value="">Todos os integrantes</option>
          {[...names].map(([id,name])=><option key={id} value={id}>{name}</option>)}
        </select>
      </div>
      <div>
        <label htmlFor={monthId} className="block text-sm font-medium">Mês da previsão</label>
        <select id={monthId} className="mt-1 w-full max-w-xs rounded border bg-white p-2 text-sm" value={selectedMonth}
          onChange={event=>{
            const month=event.currentTarget.value;
            setMonthFilter(month);
            if (month) setOpenMonths(previous=>setRecurrenceMonthsOpen(previous,[month],true));
          }}>
          <option value="">Todos os meses com previsão</option>
          {knownMonths.map(month=><option key={month} value={month}>{dashboardMonthLabel(month)}</option>)}
        </select>
      </div>
      <p role="status" className="text-sm text-gray-600">{breakdown.months.length
        ? (selectedMember?'Total previsto para este integrante no intervalo completo: ':'Total previsto no grupo no intervalo completo: ')+formatDebtCents(breakdown.visibleTotal)
        : 'Nenhuma recorrência prevista para este integrante neste intervalo.'}</p>
      {selectedMonth&&displayedMonths.length>0&&<p role="status" className="text-sm text-gray-600">
        Total previsto no mês selecionado: {formatDebtCents(visibleProjectionAmount(displayedMonths))}.
      </p>}
      {(selectedMember||selectedMonth)&&<button type="button" className="rounded border px-3 py-2 text-sm"
        onClick={()=>{setMemberFilter('');setMonthFilter('');}}>Limpar filtros da previsão</button>}
      {selectedMonth && displayedMonths.length===0 && breakdown.months.length>0
        && <p role="status" className="text-sm text-gray-600">Nenhuma recorrência prevista para este integrante no mês escolhido.</p>}
      {displayedMonths.length>1&&<div className="flex flex-wrap gap-2">
        <button type="button" className="rounded border px-3 py-2 text-sm disabled:opacity-50"
          disabled={displayedMonths.every(({month})=>openMonths.has(month))}
          onClick={()=>setOpenMonths(previous=>setRecurrenceMonthsOpen(previous,displayedKeys,true))}>Expandir meses exibidos</button>
        <button type="button" className="rounded border px-3 py-2 text-sm disabled:opacity-50"
          disabled={!displayedMonths.some(({month})=>openMonths.has(month))}
          onClick={()=>setOpenMonths(previous=>setRecurrenceMonthsOpen(previous,displayedKeys,false))}>Recolher meses exibidos</button>
      </div>}
      {displayedMonths.map(({month,rows,cents})=><details key={month} open={openMonths.has(month)}
        onToggle={event=>{
          const open=event.currentTarget.open;
          setOpenMonths(previous=>{
            if (previous.has(month)===open) return previous;
            return setRecurrenceMonthsOpen(previous,[month],open);
          });
        }} className="rounded border p-2">
        <summary className="cursor-pointer capitalize">{dashboardMonthLabel(month)}: {formatDebtCents(cents)}</summary>
        <ul className="space-y-1 p-2 text-sm">{rows.map(r=><li key={r.memberId} className="break-words">{names.get(r.memberId)}: {formatDebtCents(r.cents)}</li>)}</ul>
      </details>)}
    </>}
  </section>;
}
