'use client';

import { useEffect,useState } from 'react';
import { dashboardMonthLabel,formatDebtCents } from '@/lib/dashboardMonthlyObligations';
import { recurrenceProjection } from '@/lib/recurrenceProjection';

type Rows=NonNullable<ReturnType<typeof recurrenceProjection>>;
type State={kind:'loading'|'error'}|{kind:'ready';rows:Rows};
export function ClosedRecurrenceProjection({divvyId,members}:{divvyId:string;members:{userid:string;email?:string|null}[]}) {
  const [state,setState]=useState<State>({kind:'loading'});
  const [retry,setRetry]=useState(0);
  useEffect(()=>{
    const controller=new AbortController();
    void fetch('/api/groups/'+encodeURIComponent(divvyId)+'/recurrence-projection',{cache:'no-store',signal:controller.signal})
      .then(async r=>{
        const v=await r.json().catch(()=>null);
        if (!r.ok||v?.ok!==true||!Array.isArray(v.rows)) throw Error('Not available');
        const rows=recurrenceProjection(v.rows.map((row:Record<string,unknown>)=>({month:row?.month,member_id:row?.memberId,amount_cents:row?.cents})));
        if (!rows) throw Error('Incomplete');
        if (!controller.signal.aborted) setState({kind:'ready',rows});
      }).catch(()=>{if (!controller.signal.aborted) setState({kind:'error'});});
    return ()=>controller.abort();
  },[divvyId,retry]);
  const names=new Map(members.map((member,i)=>[member.userid,member.email||'Integrante '+(i+1)]));
  const months=new Map<string,Rows>();
  const totals=new Map<string,number>();
  if (state.kind==='ready') for (const row of state.rows) {
    if (!months.has(row.month)) months.set(row.month,[]);
    months.get(row.month)!.push(row);
    totals.set(row.memberId,(totals.get(row.memberId)??0)+row.cents);
  }
  const verified=state.kind==='ready'&&state.rows.every(row=>names.has(row.memberId));
  return <section className="my-4 space-y-3 rounded border p-4" aria-label="Previsão de recorrências após encerramento">
    <h2 className="font-semibold">Previsão das próximas recorrências</h2>
    <p className="text-sm text-gray-600">Estimativa por membro, do mês de referência do fechamento aos 11 meses seguintes. Não cria despesas nem altera saldos.</p>
    {state.kind==='loading'&&<p role="status">Carregando previsão…</p>}
    {(state.kind==='error'||state.kind==='ready'&&!verified)&&<div className="space-y-2">
      <p role="alert">Não foi possível conferir a previsão completa.</p>
      <button type="button" className="rounded border px-3 py-2 text-sm" onClick={()=>{setState({kind:'loading'});setRetry(n=>n+1);}}>Tentar novamente</button>
    </div>}
    {verified&&state.rows.length===0&&<p role="status">Nenhuma recorrência prevista neste intervalo.</p>}
    {verified&&state.rows.length>0&&<>
      <h3 className="font-medium">Total por membro no intervalo</h3>
      <ul className="space-y-1 text-sm">{[...names].map(([id,name])=><li key={id} className="break-words">{name}: {formatDebtCents(totals.get(id)??0)}</li>)}</ul>
      <h3 className="font-medium">Meses com valores previstos</h3>
      {Array.from(months,([month,rows])=><details key={month} className="rounded border p-2">
        <summary className="cursor-pointer capitalize">{dashboardMonthLabel(month)}: {formatDebtCents(rows.reduce((sum,r)=>sum+r.cents,0))}</summary>
        <ul className="space-y-1 p-2 text-sm">{rows.map(r=><li key={r.memberId} className="break-words">{names.get(r.memberId)}: {formatDebtCents(r.cents)}</li>)}</ul>
      </details>)}
    </>}
  </section>;
}
