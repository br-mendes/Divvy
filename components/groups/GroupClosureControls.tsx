'use client';

import { useId,useRef,useState } from 'react';
import { confirmedGroupClosure } from '@/lib/groupClosure';

export function GroupClosureControls({divvyId,onClosed}:{divvyId:string;onClosed:()=>void}) {
  const [review,setReview]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const gate=useRef(false);
  const help=useId();
  async function close() {
    if (gate.current) return;
    gate.current=true;setBusy(true);setError('');
    try {
      const r=await fetch('/api/groups/archive',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({divvyId})});
      const body=await r.json().catch(()=>null);
      if (!r.ok || body?.ok!==true || !confirmedGroupClosure(body.group,divvyId)) {
        setError(typeof body?.error==='string'?body.error:'Não foi possível confirmar a conclusão. Recarregue o grupo antes de tentar novamente.');
        return;
      }
      setReview(false);
      onClosed();
    } catch {
      setError('Não foi possível confirmar a conclusão. Recarregue o grupo antes de tentar novamente.');
    } finally { gate.current=false;setBusy(false); }
  }
  return <section className="mt-3 space-y-2" aria-busy={busy}>
    {!review ? <button type="button" className="rounded border px-3 py-2 text-sm" onClick={()=>setReview(true)}>Concluir grupo</button>
      : <div className="space-y-2 rounded border p-3">
        <p id={help} className="text-sm">Os valores e rateios serão conferidos. Se houver divergência, o grupo fica aberto para correção.</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={busy} className="rounded border px-3 py-2 text-sm" onClick={()=>{setReview(false);setError('');}}>Voltar sem concluir</button>
          <button type="button" disabled={busy} aria-describedby={help} className="rounded border px-3 py-2 text-sm" onClick={()=>void close()}>{busy?'Conferindo valores…':'Conferir e concluir'}</button>
        </div>
        {error&&<p role="alert" className="text-sm text-red-700">{error}</p>}
      </div>}
  </section>;
}
