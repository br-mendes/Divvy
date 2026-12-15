'use client';

import Link from 'next/link';
import { useEffect,useId,useRef,useState } from 'react';
import { confirmedGroupClosure,settlementClosurePreview } from '@/lib/groupClosure';

type Check={kind:'loading'|'error'}|{kind:'ready';preview:NonNullable<ReturnType<typeof settlementClosurePreview>>};

export function GroupClosureControls({divvyId,onClosed}:{divvyId:string;onClosed:()=>void}) {
  const [review,setReview]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [attempt,setAttempt]=useState(0);
  const [check,setCheck]=useState<Check>({kind:'loading'});
  const gate=useRef(false);
  const help=useId();
  const refresh=()=>{setCheck({kind:'loading'});setAttempt(n=>n+1);};

  useEffect(()=>{
    if(!review)return;
    const ctl=new AbortController();
    void fetch('/api/groups/'+encodeURIComponent(divvyId)+'/balances',{cache:'no-store',signal:ctl.signal})
      .then(async response=>{
        const preview=response.ok?settlementClosurePreview(await response.json().catch(()=>null),divvyId):null;
        if (!ctl.signal.aborted) setCheck(preview?{kind:'ready',preview}:{kind:'error'});
      }).catch(()=>{if (!ctl.signal.aborted) setCheck({kind:'error'});});
    return ()=>ctl.abort();
  },[review,attempt,divvyId]);

  async function close() {
    if (gate.current||check.kind!=='ready'||!check.preview.ready) return;
    gate.current=true;setBusy(true);setError('');
    try {
      const r=await fetch('/api/groups/archive',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({divvyId})});
      const body=await r.json().catch(()=>null);
      if (!r.ok || body?.ok!==true || !confirmedGroupClosure(body.group,divvyId)) {
        setError(typeof body?.error==='string'?body.error:'Não foi possível confirmar a conclusão. Atualize os dados antes de tentar novamente.');
        refresh();return;
      }
      setReview(false);onClosed();
    } catch {
      setError('Não foi possível confirmar a conclusão. Atualize os dados antes de tentar novamente.');
      refresh();
    } finally { gate.current=false;setBusy(false); }
  }
  return <section className="mt-3 space-y-2" aria-busy={busy}>
    {!review ? <button type="button" className="rounded border px-3 py-2 text-sm" onClick={()=>{setCheck({kind:'loading'});setReview(true);}}>Concluir grupo</button>
      : <div className="space-y-2 rounded border p-3">
        <p id={help} className="text-sm">Cada recebedor deve confirmar seu pagamento. O grupo só pode ser concluído sem confirmações pendentes e quando todos os saldos estiverem zerados.</p>
        {check.kind==='loading'&&<p role="status" className="text-sm">Consultando pagamentos e saldos…</p>}
        {check.kind==='error'&&<p role="alert" className="text-sm text-red-700">Não foi possível conferir pagamentos e saldos. O grupo continua aberto.</p>}
        {check.kind==='ready'&&<p role="status" className="text-sm">
          {check.preview.ready?'Todos os saldos zerados. Nenhum pagamento aguarda confirmação.'
            : 'Pagamentos aguardando confirmação: '+check.preview.pendingCount+' · Participantes com saldo em aberto: '+check.preview.openCount+'.'}
        </p>}
        <div className="flex flex-wrap items-center gap-2">
          <Link className="rounded border px-3 py-2 text-sm" href={'/groups/'+encodeURIComponent(divvyId)+'?tab=payments'}>Ver pagamentos</Link>
          <button type="button" className="rounded border px-3 py-2 text-sm disabled:opacity-60" disabled={busy||check.kind==='loading'} onClick={()=>{setError('');refresh();}}>Atualizar conferência</button>
          <button type="button" disabled={busy} className="rounded border px-3 py-2 text-sm" onClick={()=>{setReview(false);setError('');}}>Voltar sem concluir</button>
          <button type="button" disabled={busy||check.kind!=='ready'||!check.preview.ready} aria-describedby={help}
            className="rounded border px-3 py-2 text-sm disabled:opacity-60" onClick={()=>void close()}>{busy?'Conferindo valores…':'Conferir e concluir'}</button>
        </div>
        {error&&<p role="alert" className="text-sm text-red-700">{error}</p>}
      </div>}
  </section>;
}
