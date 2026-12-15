'use client';

import Link from 'next/link';
import { useEffect,useId,useRef,useState } from 'react';
import { confirmedGroupClosure,groupClosureDetails,groupClosureReadFailure,groupClosureRecoveryMessage,readGroupClosureState } from '@/lib/groupClosure';
import { settlementMoney } from '@/lib/settlement';

type Check={kind:'loading'|ReturnType<typeof groupClosureReadFailure>}|{kind:'ready';preview:NonNullable<ReturnType<typeof groupClosureDetails>>};

export function GroupClosureControls({divvyId,onClosed}:{divvyId:string;onClosed:()=>void}) {
  const [review,setReview]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [recovery,setRecovery]=useState<'checking'|'unavailable'|null>(null);
  const [attempt,setAttempt]=useState(0);
  const [check,setCheck]=useState<Check>({kind:'loading'});
  const gate=useRef(false);
  const help=useId();
  const title=useId();
  const heading=useRef<HTMLHeadingElement>(null);
  const opener=useRef<HTMLButtonElement>(null);
  const restoreFocus=useRef(false);
  const groupUrl='/groups/'+encodeURIComponent(divvyId);
  useEffect(()=>{
    if (review) heading.current?.focus();
    else if (restoreFocus.current) { opener.current?.focus(); restoreFocus.current=false; }
  },[review]);
  const refresh=()=>{setCheck({kind:'loading'});setAttempt(n=>n+1);};

  useEffect(()=>{
    if(!review||recovery)return;
    const ctl=new AbortController();
    void fetch('/api/groups/'+encodeURIComponent(divvyId)+'/balances',{cache:'no-store',signal:ctl.signal})
      .then(async response=>{
        if (!response.ok) {
          if (!ctl.signal.aborted) setCheck({kind:groupClosureReadFailure(response.status)});
          return;
        }
        const preview=groupClosureDetails(await response.json().catch(()=>null),divvyId);
        if (!ctl.signal.aborted) setCheck(preview?{kind:'ready',preview}:{kind:'error'});
      }).catch(()=>{if (!ctl.signal.aborted) setCheck({kind:'error'});});
    return ()=>ctl.abort();
  },[review,attempt,divvyId,recovery]);

  function finish() {
    setReview(false);setRecovery(null);onClosed();
  }

  // A lost POST response does not show whether the transaction committed.
  // Only a successful GET for this group can clear the write gate.
  async function reconcile(rejection?:string) {
    setRecovery('checking');
    let state:ReturnType<typeof readGroupClosureState>='unavailable';
    try {
      const response=await fetch('/api'+groupUrl,{cache:'no-store',signal:AbortSignal.timeout(12000)});
      if (response.ok) state=readGroupClosureState(await response.json(),divvyId);
    } catch { /* Keep new writes blocked while the result is unknown. */ }
    if (state==='closed') {finish();return;}
    setError(groupClosureRecoveryMessage(state,rejection));
    if (state==='open') {
      setRecovery(null);
      refresh();
    } else setRecovery('unavailable');
  }

  async function checkActualStatus() {
    if (gate.current || recovery!=='unavailable') return;
    gate.current=true;
    try {await reconcile();}
    finally {gate.current=false;}
  }

  async function close() {
    if (gate.current||recovery||check.kind!=='ready'||!check.preview.ready) return;
    gate.current=true;setBusy(true);setError('');
    try {
      let rejection:string|undefined;
      try {
        const r=await fetch('/api/groups/archive',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({divvyId})});
        const body=await r.json().catch(()=>null);
        if (r.ok && body?.ok===true && confirmedGroupClosure(body.group,divvyId)) {finish();return;}
        if ([400,403,409].includes(r.status)&&typeof body?.error==='string'&&body.error.trim()) rejection=body.error;
      } catch { /* Reconcile against the authoritative group details below. */ }
      await reconcile(rejection);
    } finally { gate.current=false;setBusy(false); }
  }
  function dismissReview() {
    if (busy||gate.current||recovery==='checking') return;
    restoreFocus.current=true;
    setReview(false);
    if (!recovery) setError('');
  }
  const preview=!recovery&&check.kind==='ready'?check.preview:null;
  return <section className="mt-3 space-y-2" aria-busy={busy||recovery==='checking'}>
    {!review ? <button ref={opener} type="button" className="rounded border px-3 py-2 text-sm" onClick={()=>{setCheck({kind:'loading'});setReview(true);}}>Concluir grupo</button>
      : <div role="region" aria-labelledby={title} onKeyDown={event=>{
        if (event.key==='Escape'&&!event.defaultPrevented&&!busy&&!gate.current&&recovery!=='checking') {
          event.preventDefault();
          dismissReview();
        }
      }} className="space-y-2 rounded border p-3">
        <h2 id={title} ref={heading} tabIndex={-1} className="font-semibold">Revisar conclusão do grupo</h2>
        <p id={help} className="text-sm">Cada recebedor deve confirmar seu pagamento. O grupo só pode ser concluído sem confirmações pendentes e quando todos os saldos estiverem zerados.</p>
        {recovery==='checking'&&<p role="status" className="text-sm">Verificando se a conclusão foi registrada…</p>}
        {!recovery&&check.kind==='loading'&&<p role="status" className="text-sm">Consultando pagamentos e saldos…</p>}
        {!recovery&&check.kind==='error'&&<p role="alert" className="text-sm text-red-700">Não foi possível conferir pagamentos e saldos. A conclusão não está disponível.</p>}
        {!recovery&&check.kind==='session'&&<div className="space-y-1 text-sm">
          <p role="alert">Sua sessão terminou. Entre novamente para conferir a conclusão.</p>
          <Link className="underline" href={'/auth/login?redirect='+encodeURIComponent(groupUrl)}>Entrar novamente</Link>
        </div>}
        {!recovery&&check.kind==='forbidden'&&<p role="alert" className="text-sm text-red-700">Sua conta não pode consultar os saldos deste grupo.</p>}
        {preview&&<div role="status" className="space-y-1 text-sm">
          <p>{preview.pendingCount===0?'Nenhum pagamento aguarda confirmação.'
            : 'Pagamentos aguardando confirmação: '+preview.pendingCount+'. Cada recebedor confirma o próprio recebimento.'}</p>
          <p>{preview.openCount===0?'Todos os saldos estão zerados.'
            : 'Participantes com saldo em aberto: '+preview.openCount+'. Confira o que cada integrante deve ou tem a receber.'}</p>
        </div>}
        {preview&&preview.outstanding.length>0&&
          <details className="rounded border p-2 text-sm">
            <summary className="cursor-pointer">Ver valores em aberto por participante</summary>
            <ul className="mt-1 space-y-1">
              {preview.outstanding.map(row=><li key={row.id} className="break-words">
                {row.name}: {row.cents<0?'deve':'tem a receber'} {settlementMoney(Math.abs(row.cents))}
              </li>)}
            </ul>
          </details>}
        <div className="flex flex-wrap items-center gap-2">
          <Link className="rounded border px-3 py-2 text-sm" href={groupUrl+'?tab=payments'+(preview?.pendingCount?'&paymentView=pending':'')}>
            {preview?.pendingCount?'Ver pagamentos pendentes':'Ver pagamentos'}
          </Link>
          {!recovery&&check.kind==='ready'&&check.preview.openCount>0&&
            <Link className="rounded border px-3 py-2 text-sm" href={groupUrl+'?tab=balances'}>Revisar saldos</Link>}
          {error&&<Link className="rounded border px-3 py-2 text-sm" href={groupUrl+'?tab=expenses'}>Revisar despesas e rateios</Link>}
          <button type="button" className="rounded border px-3 py-2 text-sm disabled:opacity-60" disabled={busy||Boolean(recovery)||check.kind==='loading'} onClick={()=>{setError('');refresh();}}>Atualizar conferência</button>
          <button type="button" disabled={busy||recovery==='checking'} className="rounded border px-3 py-2 text-sm" onClick={dismissReview}>{recovery?'Voltar à página do grupo':'Voltar sem concluir'}</button>
          {recovery&&<button type="button" className="rounded border px-3 py-2 text-sm disabled:opacity-60" disabled={recovery==='checking'} onClick={()=>void checkActualStatus()}>Consultar estado do grupo</button>}
          <button type="button" disabled={busy||Boolean(recovery)||check.kind!=='ready'||!check.preview.ready} aria-describedby={help}
            className="rounded border px-3 py-2 text-sm disabled:opacity-60" onClick={()=>void close()}>{busy?'Conferindo valores…':'Conferir e concluir'}</button>
        </div>
        {error&&<p role="alert" className="text-sm text-red-700">{error}</p>}
      </div>}
  </section>;
}
