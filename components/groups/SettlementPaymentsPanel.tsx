'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { financialActionsBlocked, settlementReceipt } from '@/lib/financialPanelState';
import { settlementMoney } from '@/lib/settlement';
import { historyViews, type HistoryView } from '@/lib/settlementHistory';

type State='pending'|'confirmed'|'rejected'|'withdrawn';
type Member={userid:string;email:string|null};
type Report={id:string;from_user_id:string;to_user_id:string;amount_cents:number;paid_on:string;status:State};
type Listing={records:Report[];nextCursor:string|null;currentUser:string;today:string};
const statusLabel:Record<State,string>={pending:'Aguardando confirmação',confirmed:'Confirmado',rejected:'Recusado',withdrawn:'Cancelado por quem pagou'};
const dateLabel=(s:string)=>s.split('-').reverse().join('/');
const button='rounded border border-gray-300 px-3 py-2 text-sm font-medium text-gray-900 disabled:opacity-50';
const field='w-full rounded border border-gray-300 bg-white px-3 py-2 text-gray-900';

export function SettlementPaymentsPanel({divvyId,members,archived}:{divvyId:string;members:Member[];archived:boolean}) {
  const endpoint='/api/groups/'+divvyId+'/settlements/payments';
  const [data,setData]=useState<Listing|null>(null);
  const [error,setError]=useState('');
  const [historyError,setHistoryError]=useState('');
  const [loading,setLoading]=useState(true);
  const [view,setView]=useState<HistoryView>('all');
  const [pages,setPages]=useState<(string|null)[]>([null]);
  const [notice,setNotice]=useState('');
  const [busy,setBusy]=useState(false);
  const [refresh,setRefresh]=useState(0);
  const [showForm,setShowForm]=useState(false);
  const request=useRef<{fingerprint:string;id:string}|null>(null);
  const locked=useRef(false);
  const writingBlocked=financialActionsBlocked({archived,busy,loading,loadError:historyError});
  const contacts=new Map(members.map((m,i)=>[m.userid,m.email||'Integrante '+(i+1)]));
  const name=(id:string)=>id===data?.currentUser?'Você':contacts.get(id)??'Ex-integrante ('+id.slice(0,8)+')';
  const recipients=members.filter(m=>m.userid!==data?.currentUser);

  useEffect(()=> {
    const controller=new AbortController();
    setLoading(true);setHistoryError('');
    const params=new URLSearchParams({view});
    const after=pages[pages.length-1];
    if(after)params.set('after',after);
    fetch(endpoint+'?'+params,{cache:'no-store',signal:controller.signal}).then(async r=>{
      const json=await r.json();
      if(controller.signal.aborted)return;
      if(!r.ok||!Array.isArray(json.records))throw new Error(json.message||'Não foi possível carregar os acertos.');
      setData(json as Listing);
    }).catch(e=>{if(!controller.signal.aborted)setHistoryError(e instanceof Error?e.message:'Falha ao consultar acertos.');})
      .finally(()=>{if(!controller.signal.aborted)setLoading(false);});
    return ()=>controller.abort();
  },[endpoint,refresh,view,pages]);

  async function act(method:'POST'|'PATCH',payload:object,success:string,expected?:{id:string;status:State}) {
    if(locked.current||writingBlocked||!data)return false;
    locked.current=true;
    setBusy(true);setError('');setNotice('');
    try{
      const r=await fetch(endpoint,{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
      const json=await r.json().catch(()=>null);
      if(!r.ok)throw new Error(json?.message||'Não foi possível concluir a operação.');
      const receipt=settlementReceipt(json,expected);
      if(!receipt) throw new Error('O servidor não confirmou o acerto. Atualize o histórico antes de tentar novamente.');
      if(method==='POST'){
        setView('all');
        setPages([null]);
      }
      setNotice(method==='POST'&&receipt.status!=='pending'?'Este acerto já foi registrado. Confira o estado no histórico.':success);
      return true;
    } catch(e) {
      setError(e instanceof Error?e.message:'Falha ao registrar acerto.');
      return false;
    } finally {
      locked.current=false;
      setBusy(false);
      setLoading(true);
      setRefresh(n=>n+1);
    }
  }

  async function report(e:FormEvent<HTMLFormElement>){
    e.preventDefault();
    const f=new FormData(e.currentTarget);
    const values={recipient:f.get('recipient'),amount:f.get('amount'),paidOn:f.get('paidOn')};
    const fingerprint=JSON.stringify(values);
    if(request.current?.fingerprint!==fingerprint)request.current={fingerprint,id:crypto.randomUUID()};
    if(await act('POST',{...values,requestId:request.current.id},'Acerto informado. Aguardando quem recebeu.')){
      request.current=null;
      setShowForm(false);
    }
  }
  function decision(id:string,status:Exclude<State,'pending'>){
    void act('PATCH',{id,status},'Acerto '+(status==='confirmed'?'confirmado. Pode ser consultado no saldo geral.':status==='rejected'?'recusado.':'cancelado.'),{id,status});
  }

  return <section className="space-y-4 text-gray-900" aria-labelledby="settlement-payments-title">
    <div>
      <h2 id="settlement-payments-title" className="text-lg font-semibold">Acertos do grupo</h2>
      <p className="text-sm text-gray-700">Registre um pagamento que já fez fora do Divvy. Só quem recebeu pode confirmar; nenhuma transferência é enviada pelo aplicativo.</p>
    </div>
    {archived&&<p className="text-sm text-gray-700">Grupo arquivado. O histórico está disponível apenas para consulta.</p>}
    {error&&<p role="alert" className="text-sm text-red-700">{error}</p>}
    {notice&&<p role="status" className="text-sm text-green-700">{notice}</p>}
    {historyError&&<p role="alert" className="text-sm text-red-700">{historyError}</p>}
    {historyError&&<button type="button" className={button} disabled={busy||loading} onClick={()=>{setLoading(true);setRefresh(n=>n+1);}}>Atualizar histórico</button>}
    {!!data&&!archived&&recipients.length>0&&(
      <button className={button} type="button" aria-expanded={showForm} disabled={busy || (writingBlocked && !showForm)}
        onClick={()=>setShowForm(v=>!v)}>{showForm?'Fechar formulário':'Informar pagamento'}</button>
    )}
    {!!data&&showForm&&!archived&&(
      <form onSubmit={report} className="rounded-lg border border-gray-200 p-4">
        <fieldset disabled={writingBlocked} className="grid gap-3 sm:grid-cols-2">
          <legend className="font-semibold">Pagamento já feito</legend>
          <label className="sm:col-span-2">Quem recebeu
            <select name="recipient" className={field} required defaultValue="">
              <option value="" disabled>Selecione um integrante</option>
              {recipients.map(m=><option key={m.userid} value={m.userid}>{name(m.userid)}</option>)}
            </select>
          </label>
          <label>Valor em reais<input className={field} name="amount" inputMode="decimal" placeholder="Ex.: 59,90" required /></label>
          <label>Data do pagamento<input className={field} type="date" name="paidOn" defaultValue={data.today} max={data.today} min="2000-01-01" required /></label>
          <button type="submit" className={button}>Informar acerto</button>
        </fieldset>
      </form>
    )}
    <div>
      <label className="block max-w-xs text-sm font-medium" htmlFor="settlement-history-view">Mostrar no histórico</label>
      <select id="settlement-history-view" className={field+' max-w-xs'} value={view} disabled={busy}
        onChange={event=>{setLoading(true);setHistoryError('');setView(event.currentTarget.value as HistoryView);setPages([null]);}}>
        {Object.entries(historyViews).map(([key,label])=><option key={key} value={key}>{label}</option>)}
      </select>
    </div>
    {loading&&<p role="status">Carregando acertos…</p>}
    {!loading&&!historyError&&data?.records.length===0&&<p className="text-sm text-gray-700">
      {view==='awaiting_me'?'Nenhum acerto aguarda sua confirmação.':view==='all'&&pages.length===1?'Nenhum acerto registrado neste grupo.':'Nenhum acerto nesta página para o filtro selecionado.'}
    </p>}
    {!loading&&!historyError&&data?.records.map(record=>(
      <article key={record.id} className="space-y-2 rounded-lg border border-gray-200 p-4">
        <h3 className="break-words font-semibold">{name(record.from_user_id)} → {name(record.to_user_id)} · {settlementMoney(record.amount_cents)}</h3>
        <p className="text-sm">{dateLabel(record.paid_on)} · {statusLabel[record.status]}</p>
        {!archived&&record.status==='pending'&&record.to_user_id===data.currentUser&&(
          <div className="flex flex-wrap gap-2">
            <button type="button" className={button} disabled={writingBlocked} onClick={()=>decision(record.id,'confirmed')}>Confirmar recebimento</button>
            <button type="button" className={button} disabled={writingBlocked} onClick={()=>decision(record.id,'rejected')}>Recusar</button>
          </div>
        )}
        {!archived&&record.status==='pending'&&record.from_user_id===data.currentUser&&(
          <button type="button" className={button} disabled={writingBlocked} onClick={()=>decision(record.id,'withdrawn')}>Cancelar registro</button>
        )}
      </article>
    ))}
    <nav aria-label="Páginas do histórico de acertos" className="flex flex-wrap items-center gap-2">
      <button type="button" className={button} disabled={loading||busy||pages.length===1}
        onClick={()=>{setLoading(true);setPages(p=>p.slice(0,-1));}}>Anteriores</button>
      <span className="text-sm">Página {pages.length}</span>
      <button type="button" className={button} disabled={loading||busy||!!historyError||!data?.nextCursor}
        onClick={()=>{if(data?.nextCursor){const cursor=data.nextCursor;setLoading(true);setPages(p=>[...p,cursor]);}}}>Mais antigos</button>
    </nav>
  </section>;
}
