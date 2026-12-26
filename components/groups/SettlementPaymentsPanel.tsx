'use client';

import { useSearchParams } from 'next/navigation';
import { useAuth } from '@/hooks/useAuth';
import { historyPaymentInRange, paymentDecisionDetailsMatch } from '@/lib/divvyPaymentReviewView';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { financialActionsBlocked, settlementReceipt } from '@/lib/financialPanelState';
import { canShowLastSettlementPage, settlementHistoryErrorText, settlementHistoryFailure, type SettlementHistoryFailure } from '@/lib/settlementHistoryLoad';
import { confirmedSettlementReport, prepareSettlementReport, settlementAmount, type SettlementReport } from '@/lib/settlementReport';
import { settlementDecisionMatches, settlementDecisionTime, type SettlementDecisionReview } from '@/lib/settlementDecisionDetails';
import { pendingPaymentMessage, sameReportForReview } from '@/lib/settlementPaymentPresentation';
import { searchSettlementPage } from '@/lib/settlementPageSearch';
import { settlementMoney } from '@/lib/settlement';
import { filterSettlementDirection, orderSettlementPage, settlementDirections, settlementPageOrders, visibleSettlementMoney, visibleSettlementTotals, type SettlementDirection, type SettlementPageOrder } from '@/lib/settlementVisibleHistory';
import { emptySettlementHistoryMessage, historyViews, type HistoryView } from '@/lib/settlementHistory';

import { readSettlementListing, scopedSettlementReceipt, type SettlementState as State } from '@/lib/settlementListing';
type Member={userid:string;email:string|null};

const statusLabel:Record<State,string>={pending:'Aguardando confirmação',confirmed:'Confirmado',rejected:'Recusado',withdrawn:'Cancelado por quem pagou'};
const dateLabel=(s:string)=>s.split('-').reverse().join('/');
const button='rounded border border-gray-300 px-3 py-2 text-sm font-medium text-gray-900 disabled:opacity-50';
const field='w-full rounded border border-gray-300 bg-white px-3 py-2 text-gray-900';

type SettlementPanelProps = {divvyId:string;members:Member[];archived:boolean};
type DecisionStatus = Exclude<State,'pending'>;

export function SettlementPaymentsPanel(props:SettlementPanelProps) {
  const {user,loading}=useAuth();
  if (loading) return <p role="status">Carregando sessão…</p>;
  if (!user) return <p role="status">Entre novamente para consultar os acertos.</p>;
  return <ScopedSettlementPaymentsPanel key={props.divvyId+':'+user.id} {...props} userId={user.id} />;
}

function ScopedSettlementPaymentsPanel({divvyId,members,archived,userId}:SettlementPanelProps&{userId:string}) {
  const initialPending=useSearchParams().get('paymentView')==='pending';
  const endpoint='/api/groups/'+divvyId+'/settlements/payments';
  const [data,setData]=useState<ReturnType<typeof readSettlementListing>>(null);
  const [error,setError]=useState('');
  const [historyFailure,setHistoryFailure]=useState<SettlementHistoryFailure|null>(null);
  const historyError=historyFailure ? settlementHistoryErrorText[historyFailure] : '';
  const lastPage=useRef<string|null>(null);
  const draftOwner=useRef<string|null>(null);
  const [loading,setLoading]=useState(true);
  const [historySearch,setHistorySearch]=useState('');
  const [direction,setDirection]=useState<SettlementDirection>('all');
  const [pageOrder,setPageOrder]=useState<SettlementPageOrder>('original');
  const historyInput=useRef<HTMLInputElement>(null);
  const historyOrderId=useId();
  const historyDirectionId=useId();
  const historySearchId=useId();
  const historySearchHint=useId();
  const [view,setView]=useState<HistoryView>(initialPending?'pending':'all');
  const [paidFrom,setPaidFrom]=useState('');
  const [paidTo,setPaidTo]=useState('');
  const [uncertainAfterRead,setUncertainAfterRead]=useState<number|null>(null);
  const [pendingReport,setPendingReport]=useState<{requestId:string; report:SettlementReport; checkedAbsent:boolean}|null>(null);
  const readSequence=useRef(0);
  const [verifiedRead,setVerifiedRead]=useState(0);
  const uncertainMutation=uncertainAfterRead!==null;
  const historyDatesIssue=!!paidFrom&&!!paidTo&&paidFrom>paidTo;
  const [pages,setPages]=useState<(string|null)[]>([null]);
  const cursor=pages[pages.length-1];
  const pageKey=JSON.stringify([view,cursor]);
  const staleRead=canShowLastSettlementPage(historyFailure,lastPage.current,pageKey);
  const [notice,setNotice]=useState('');
  const [busy,setBusy]=useState(false);
  const [refresh,setRefresh]=useState(0);
  const [showForm,setShowForm]=useState(false);
  const [amount,setAmount]=useState('');
  const [recipient,setRecipient]=useState('');
  const [paidOn,setPaidOn]=useState<string|null>(null);
  const [reportReview,setReportReview]=useState<SettlementReport|null>(null);
  const [review,setReview]=useState<SettlementDecisionReview|null>(null);
  const reportFormId=useId();
  const historyViewId=useId();
  const reportReviewTitle=useId();
  const decisionReviewTitle=useId();
  const reportReviewHeading=useRef<HTMLHeadingElement>(null);
  const reportRecipient=useRef<HTMLSelectElement>(null);
  const decisionReviewHeading=useRef<HTMLHeadingElement>(null);
  const reviewTrigger=useRef<{id:string;status:DecisionStatus}|null>(null);
  const actionButtons=useRef(new Map<string,HTMLButtonElement>());
  const sectionTitle=useRef<HTMLHeadingElement>(null);
  const amountHint=useId();
  const cents=settlementAmount(amount);
  const requests=useRef(new Map<string,string>());
  const locked=useRef(false);
  const baseBlocked=uncertainMutation||financialActionsBlocked({archived,busy,loading,loadError:historyError});
  const writingBlocked=baseBlocked||pendingReport!==null;
  const reportBlocked=baseBlocked||Boolean(pendingReport&&!pendingReport.checkedAbsent);
  const contacts=new Map(members.map((m,i)=>[m.userid,m.email||'Integrante '+(i+1)]));
  const name=(id:string)=>id===data?.currentUser?'Você':contacts.get(id)??'Ex-integrante ('+id.slice(0,8)+')';
  const recipients=members.filter(m=>m.userid!==data?.currentUser);
  const pageRecords=data?.records??[];
  const matchingRecords=searchSettlementPage(data?filterSettlementDirection(pageRecords,data.currentUser,direction).filter(record=>historyPaymentInRange(record.paid_on,paidFrom,paidTo)):[],historySearch,row=>[name(row.from_user_id),name(row.to_user_id),row.paid_on,dateLabel(row.paid_on),statusLabel[row.status]].join(' '));
  const visibleRecords=orderSettlementPage(matchingRecords,pageOrder);
  const visibleTotals=visibleSettlementTotals(visibleRecords);
  const hasPageFilters=direction!=='all'||Boolean(historySearch.trim())||Boolean(paidFrom||paidTo);

  useEffect(()=> {
    const controller=new AbortController();
    const currentRead=++readSequence.current;
    setLoading(true);setHistoryFailure(null);
    const params=new URLSearchParams({view});
    if(cursor)params.set('after',cursor);
    fetch(endpoint+'?'+params,{cache:'no-store',signal:controller.signal}).then(async r=>{
      if (controller.signal.aborted) return;
      if (r.status!==200) {
        const failure=settlementHistoryFailure(r.status);
        if (failure==='forbidden'||failure==='session'||failure==='not-found') {
          lastPage.current=null;
          setData(null);
          setReview(null);
          setReportReview(null);
        }
        setHistoryFailure(failure);
        return;
      }
      const json=await r.json().catch(()=>null);
      if(controller.signal.aborted)return;
      const listing=readSettlementListing(json,{groupId:divvyId,userId});
      if(!listing) { setHistoryFailure('invalid'); return; }
      if (draftOwner.current && draftOwner.current!==listing.currentUser) {
        setReview(null);
        setReportReview(null);
        setShowForm(false);
        setRecipient('');
        setAmount('');
        setPaidOn(null);
        requests.current.clear();
        setUncertainAfterRead(null);
        setPendingReport(null);
      }
      draftOwner.current=listing.currentUser;
      lastPage.current=pageKey;
      setData(listing);
      setVerifiedRead(currentRead);
    }).catch(()=>{if(!controller.signal.aborted)setHistoryFailure('unavailable');})
      .finally(()=>{if(!controller.signal.aborted)setLoading(false);});
    return ()=>controller.abort();
  },[endpoint,refresh,view,cursor,pageKey,divvyId,userId]);

  useEffect(()=>{if(reportReview)reportReviewHeading.current?.focus();},[reportReview]);
  useEffect(()=>{if(review&&!loading&&!historyError&&!busy)decisionReviewHeading.current?.focus();},[review,loading,historyError,busy]);

  function startDecision(record: NonNullable<typeof data>['records'][number],status:DecisionStatus) {
    reviewTrigger.current={id:record.id,status};
    setError('');
    setReview({record:{...record},status});
  }

  function awaitingMe() {
    clearPageFilters();
    if (view !== 'awaiting_me' || pages.length > 1) {
      setLoading(true);
      setHistoryFailure(null);
      setView('awaiting_me');
      setPages([null]);
    }
  }

  function clearPageFilters() {
    setReview(null);
    setHistorySearch('');
    setDirection('all');
    setPaidFrom('');
    setPaidTo('');
  }

  function resetHistoryFilters() {
    clearPageFilters();
    historyInput.current?.focus();
  }

  function leaveDecision() {
    const trigger=reviewTrigger.current;
    setReview(null);
    requestAnimationFrame(()=>{
      const button=trigger && actionButtons.current.get(trigger.id+trigger.status);
      (button || sectionTitle.current)?.focus();
    });
  }

  function decisionButton(id:string,status:DecisionStatus) {
    return (element:HTMLButtonElement|null)=>{
      if(element)actionButtons.current.set(id+status,element);
      else actionButtons.current.delete(id+status);
    };
  }

  async function act(method:'POST'|'PATCH',payload:Record<string,unknown>,success:string,expected:({id:string;status:State; details:SettlementDecisionReview['record']})|SettlementReport) {
    if(locked.current||(method==='POST'?reportBlocked:writingBlocked)||!data)return false;
    const requestId=typeof payload.requestId==='string'?payload.requestId:undefined;
    const uncertain=()=>{
      setUncertainAfterRead(readSequence.current);
      if (method==='POST'&&requestId&&'recipient' in expected) setPendingReport({requestId,report:expected,checkedAbsent:false});
    };
    locked.current=true;
    setBusy(true);setError('');setNotice('');
    try{
      const r=await fetch(endpoint,{method,headers:{'Content-Type':'application/json'},body:JSON.stringify({...payload,actorId:userId})});
      const json=await r.json().catch(()=>null);
      if(!r.ok) {
        if (r.status>=500) uncertain();
        setError(r.status>=500?'Não foi possível confirmar a alteração do acerto.'
          : r.status===401?'Entre novamente para alterar este acerto.'
          : r.status===403?'A conta atual não pode alterar este acerto.'
          : 'A alteração não foi aceita. Confira o histórico atualizado.');
        return false;
      }
      const receipt=expected && 'recipient' in expected
        ? confirmedSettlementReport(json,expected,data.currentUser) : paymentDecisionDetailsMatch(json,expected.details) ? settlementReceipt(json,expected) : null;
      if(!receipt||!scopedSettlementReceipt(json,{groupId:divvyId,userId,requestId},r.status,method)) {
        uncertain();
        setError('O servidor não confirmou os dados da alteração do acerto.');
        return false;
      }
      if(method==='POST'){
        setView('all');
        clearPageFilters();
        setPages([null]);
      }
      setNotice(method==='POST'&&r.status===200?'Este acerto já foi registrado. Confira o estado no histórico.':success);
      return true;
    } catch {
      uncertain();
      setError('A conexão caiu antes de confirmar a alteração.');
      return false;
    } finally {
      locked.current=false;
      setBusy(false);
      setLoading(true);
      setRefresh(n=>n+1);
    }
  }

  function reportValues() {
    if (!data) return null;
    const values=prepareSettlementReport({recipient,amount,paidOn:paidOn??data.today},data.today,data.currentUser);
    return values && recipients.some(member=>member.userid===values.recipient) ? values : null;
  }

  function reviewReport(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(locked.current||writingBlocked||reportReview) return;
    setNotice('');
    const values=reportValues();
    if(!values) {
      setError('Confira quem recebeu, o valor em reais e a data do pagamento.');
      return;
    }
    setError('');
    setReportReview(values);
  }

  function editReport(){
    if (pendingReport) return;
    setReportReview(null);
    setError('');
    requestAnimationFrame(()=>reportRecipient.current?.focus());
  }

  async function report(){
    if(locked.current||reportBlocked||!data||!reportReview) return;
    const values=pendingReport?.report??reportValues();
    if(!values||!sameReportForReview(reportReview,values)){
      setReportReview(null);
      setError('Os dados do pagamento mudaram. Confira e revise novamente antes de enviar.');
      return;
    }
    const fingerprint=JSON.stringify([values.recipient,values.amount,values.paidOn]);
    let requestId=pendingReport?.requestId??requests.current.get(fingerprint);
    if(!requestId){
      requestId=crypto.randomUUID();
      requests.current.set(fingerprint,requestId);
    }
    if(await act('POST',{recipient:values.recipient,amount:values.amount,paidOn:values.paidOn,requestId},'Acerto informado. Aguardando quem recebeu.',values)){
      requests.current.delete(fingerprint);
      setPendingReport(null);
      setAmount('');
      setRecipient('');
      setPaidOn(null);
      setReportReview(null);
      setShowForm(false);
      sectionTitle.current?.focus();
    }
  }

  async function checkReport() {
    if (!pendingReport||locked.current) return;
    locked.current=true;setBusy(true);setError('');
    try {
      const r=await fetch(endpoint+'?'+new URLSearchParams({requestId:pendingReport.requestId}),{cache:'no-store'});
      const json=await r.json().catch(()=>null);
      if (!scopedSettlementReceipt(json,{groupId:divvyId,userId,requestId:pendingReport.requestId},r.status,'GET')) throw new Error('Tentativa não confirmada');
      if (json.record===null) {
        setPendingReport({...pendingReport,checkedAbsent:true});
        setUncertainAfterRead(null);
        setNotice('A tentativa ainda não foi encontrada. Você pode reenviar exatamente o mesmo registro.');
      } else {
        const receipt=confirmedSettlementReport(json,pendingReport.report,userId);
        if (!receipt) throw new Error('Tentativa diferente');
        requests.current.delete(JSON.stringify([pendingReport.report.recipient,pendingReport.report.amount,pendingReport.report.paidOn]));
        setPendingReport(null);setUncertainAfterRead(null);setAmount('');setRecipient('');setPaidOn(null);
        setReportReview(null);setShowForm(false);setView('all');clearPageFilters();setPages([null]);setLoading(true);setRefresh(n=>n+1);
        setNotice('Este acerto já foi registrado. Confira o estado no histórico.');
      }
    } catch {
      setPendingReport({...pendingReport,checkedAbsent:false});
      setError('Não foi possível conferir esta tentativa. Confira antes de reenviar.');
    } finally { locked.current=false;setBusy(false); }
  }

  async function decision(id:string,status:DecisionStatus){
    if(locked.current||writingBlocked||!review) return;
    if(!settlementDecisionMatches(review,pageRecords.find(record=>record.id===id))) {
      leaveDecision();
      setError('O acerto mudou no histórico. Revise os dados atualizados antes de decidir.');
      return;
    }
    if(await act('PATCH',{id,status},'Acerto '+(status==='confirmed'?'confirmado. Pode ser consultado no saldo geral.':status==='rejected'?'recusado.':'cancelado.'),{id,status,details:review.record})){
      setReview(null);
      sectionTitle.current?.focus();
    }
  }

  const changedDecision = !!review && !loading && !historyError
    && !settlementDecisionMatches(review,pageRecords.find(record=>record.id===review.record.id));
  return <section className="space-y-4 text-gray-900" aria-labelledby="settlement-payments-title">
    <div>
      <h2 ref={sectionTitle} tabIndex={-1} id="settlement-payments-title" className="text-lg font-semibold">Acertos do grupo</h2>
      <p className="text-sm text-gray-700">Enquanto o grupo estiver aberto, registre pagamentos totais ou parciais feitos fora do Divvy. Só quem recebeu pode confirmar; nenhuma transferência é enviada pelo aplicativo.</p>
    </div>
    {archived&&<p className="text-sm text-gray-700">Grupo arquivado. O histórico está disponível apenas para consulta.</p>}
    {error&&<p role="alert" className="text-sm text-red-700">{error}</p>}
    {pendingReport&&<div className="space-y-2 rounded border border-amber-400 p-3">
      <p className="text-sm">Confira a tentativa exata antes de reenviar. A consulta não altera pagamentos.</p>
      <button type="button" className={button} disabled={busy} onClick={()=>void checkReport()}>Conferir tentativa</button>
    </div>}
    {uncertainMutation&&!pendingReport&&<div className="space-y-2 rounded border border-amber-400 p-3">
      <p className="text-sm">Confira o histórico após carregar. A consulta não reenvia a alteração.</p>
      <button type="button" className={button} disabled={busy||loading||!!historyError||!data||verifiedRead<=(uncertainAfterRead??0)}
        onClick={()=>{if (uncertainAfterRead===null||verifiedRead<=uncertainAfterRead) return; setUncertainAfterRead(null);setReview(null);setReportReview(null);setError('');}}>Já conferi os acertos</button>
    </div>}
    {notice&&<p role="status" className="text-sm text-green-700">{notice}</p>}
    {changedDecision&&<div className="space-y-2 rounded border border-amber-400 p-3">
      <p role="alert" className="text-sm">O acerto mudou ou saiu desta página. Encerre esta revisão e confira o histórico atualizado.</p>
      <button type="button" className={button} onClick={leaveDecision}>Encerrar revisão desatualizada</button>
    </div>}
    {historyError&&<p role="alert" className="text-sm text-red-700">{historyError}</p>}
    {!!data&&!archived&&recipients.length>0&&(
      <button className={button} type="button" aria-expanded={showForm} aria-controls={reportFormId} disabled={busy || pendingReport!==null || (writingBlocked && !showForm)}
        onClick={()=>{setReportReview(null);setShowForm(v=>!v);}}>{showForm?'Fechar formulário':'Informar pagamento'}</button>
    )}
    <div id={reportFormId} hidden={!showForm}>
    {!!data&&showForm&&!archived&&(
      <form onSubmit={reviewReport} hidden={!!reportReview} aria-busy={busy} className="rounded-lg border border-gray-200 p-4">
        <fieldset disabled={writingBlocked} className="grid gap-3 sm:grid-cols-2">
          <legend className="font-semibold">Pagamento total ou parcial já feito</legend>
          <p className="text-sm text-gray-700 sm:col-span-2">Em um pagamento parcial, informe apenas o valor desta parcela. Registre as próximas parcelas separadamente, depois de pagá-las. O saldo geral é ajustado pelo valor confirmado, não pelo valor total da dívida.</p>
          <label className="sm:col-span-2">Quem recebeu
            <select ref={reportRecipient} name="recipient" className={field} required value={recipients.some(member=>member.userid===recipient)?recipient:''} onChange={event=>setRecipient(event.currentTarget.value)}>
              <option value="" disabled>Selecione um integrante</option>
              {recipients.map(m=><option key={m.userid} value={m.userid}>{name(m.userid)}</option>)}
            </select>
          </label>
          <label>Valor em reais
            <input className={field} name="amount" inputMode="decimal" placeholder="Ex.: 1.234,56" value={amount}
              onChange={event=>setAmount(event.target.value)} aria-describedby={amountHint} aria-invalid={Boolean(amount.trim() && !cents)} required />
            <span id={amountHint} className="text-sm text-gray-600">
              {cents ? 'Valor a registrar neste pagamento: '+settlementMoney(cents) : amount.trim()
                ? 'Use um valor positivo em reais, com até duas casas decimais.' : 'Exemplo: se você devia R$ 100,00 e pagou R$ 40,00, informe 40,00.'}
            </span>
          </label>
          <label>Data do pagamento<input className={field} type="date" name="paidOn" value={paidOn??data.today} onChange={event=>setPaidOn(event.currentTarget.value)} max={data.today} min="2000-01-01" required /></label>
          <button type="submit" className={button}>Revisar pagamento</button>
          <button type="button" className={button} onClick={()=>{setAmount('');setRecipient('');setPaidOn(null);setError('');}}>Limpar formulário</button>
        </fieldset>
      </form>
    )}
    {reportReview&&showForm&&!archived&&(
      <section aria-labelledby={reportReviewTitle} aria-busy={busy} className="space-y-3 rounded-lg border border-gray-200 p-4"
        onKeyDown={event=>{if(event.key==='Escape'&&!busy&&!locked.current){event.preventDefault();editReport();}}}>
        <h3 id={reportReviewTitle} ref={reportReviewHeading} tabIndex={-1} className="font-semibold">Revise o pagamento antes de informar</h3>
        <dl className="grid gap-1 break-words text-sm">
          <div><dt className="inline font-medium">Quem pagou: </dt><dd className="inline">Você</dd></div>
          <div><dt className="inline font-medium">Recebedor informado: </dt><dd className="inline">{name(reportReview.recipient)}</dd></div>
          <div><dt className="inline font-medium">Valor e data: </dt><dd className="inline">{settlementMoney(reportReview.amountCents)} · {dateLabel(reportReview.paidOn)}</dd></div>
        </dl>
        <p className="text-sm text-gray-700">Nenhum dinheiro será enviado. O saldo só muda quando essa pessoa confirmar que recebeu esse valor.</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={button} disabled={reportBlocked} onClick={()=>void report()}>{busy?'Registrando acerto…':pendingReport?'Reenviar mesma tentativa':'Informar este pagamento'}</button>
          <button type="button" className={button} disabled={busy||pendingReport!==null} onClick={editReport}>Editar dados</button>
        </div>
      </section>
    )}
    </div>
    <div className="flex flex-wrap items-end gap-2">
      <div>
      <label className="block max-w-xs text-sm font-medium" htmlFor={historyViewId}>Mostrar no histórico</label>
      <select id={historyViewId} className={field+' max-w-xs'} value={view} disabled={busy}
        onChange={event=>{setLoading(true);setHistoryFailure(null);setView(event.currentTarget.value as HistoryView);setReview(null);setPages([null]);}}>
        {Object.entries(historyViews).map(([key,label])=><option key={key} value={key}>{label}</option>)}
      </select>
      </div>
      <button type="button" className={button} disabled={busy||loading||(!hasPageFilters&&view==='awaiting_me'&&pages.length===1)}
        onClick={awaitingMe}>Ver o que aguarda minha confirmação</button>
      <button type="button" className={button} disabled={busy||loading}
        onClick={()=>{setLoading(true);setRefresh(n=>n+1);}}>{historyError?'Tentar carregar novamente':'Atualizar página do histórico'}</button>
    </div>
    <fieldset className="space-y-2 rounded border p-3">
      <legend className="px-1 font-medium">Filtros desta página</legend>
    <div>
      <label className="block max-w-xs text-sm font-medium" htmlFor={historyDirectionId}>Participação nesta página</label>
      <select id={historyDirectionId} className={field+' max-w-xs'} value={direction} disabled={busy}
        onChange={event=>{setReview(null);setDirection(event.currentTarget.value as SettlementDirection);}}>
        {Object.entries(settlementDirections).map(([key,label])=><option key={key} value={key}>{label}</option>)}
      </select>
    </div>
    <div className="max-w-md space-y-1">
      <label htmlFor={historySearchId} className="block text-sm font-medium">Buscar nesta página</label>
      <div className="flex flex-wrap items-center gap-2">
        <input id={historySearchId} ref={historyInput} disabled={busy} className={field+' min-w-0 flex-1'} type="search"
          aria-describedby={historySearchHint} value={historySearch}
          onChange={event=>{setReview(null);setHistorySearch(event.currentTarget.value);}} />
        {historySearch && <button type="button" className={button} disabled={busy} onClick={()=>{setReview(null);setHistorySearch('');historyInput.current?.focus();}}>Limpar busca</button>}
      </div>
      <p id={historySearchHint} className="text-sm text-gray-600">Busca, participação e datas filtram só os acertos carregados nesta página. “Mostrar no histórico” filtra o histórico inteiro.</p>
    </div>
      <div className="flex flex-wrap gap-2">
        <label className="text-sm">Pago a partir de
          <input className={field} type="date" disabled={busy} value={paidFrom} aria-invalid={historyDatesIssue}
            onChange={event=>{setReview(null);setPaidFrom(event.currentTarget.value);}} />
        </label>
        <label className="text-sm">Pago até
          <input className={field} type="date" disabled={busy} value={paidTo} aria-invalid={historyDatesIssue}
            onChange={event=>{setReview(null);setPaidTo(event.currentTarget.value);}} />
        </label>
      </div>
      {historyDatesIssue&&<p role="alert" className="text-sm">A data inicial do filtro não pode ser posterior à data final.</p>}
      {hasPageFilters && <button type="button" className={button} disabled={busy} onClick={resetHistoryFilters}>Limpar filtros desta página</button>}
      <div>
        <label htmlFor={historyOrderId} className="block text-sm font-medium">Ordenar acertos desta página</label>
        <select id={historyOrderId} value={pageOrder} disabled={busy} className={field+' max-w-xs'}
          onChange={event=>{setReview(null);setPageOrder(event.currentTarget.value as SettlementPageOrder);}}>
          {Object.entries(settlementPageOrders).map(([key,label])=><option key={key} value={key}>{label}</option>)}
        </select>
      </div>
    </fieldset>
    {loading&&<p role="status">Carregando acertos…</p>}
    {staleRead&&<p role="status" className="text-sm text-amber-800">Mostrando a última leitura desta página, só para consulta. Os acertos podem ter mudado.</p>}
    <p role="status" className="text-sm text-gray-700">
      {!loading&&!historyError&&!historyDatesIssue&&data && (pageRecords.length===0 ? emptySettlementHistoryMessage(view,pages.length)
        : hasPageFilters ? (visibleRecords.length ? visibleRecords.length+' de '+pageRecords.length+' acertos exibidos.'
          : 'Nenhum acerto corresponde aos filtros nesta página.') : pageRecords.length+' acertos nesta página.')}
    </p>
    {!loading&&!historyError&&data&&visibleRecords.length>0&&<div aria-label="Valores dos acertos exibidos" className="rounded-lg border border-gray-200 p-3 text-sm">
      <p className="font-semibold">Valores dos acertos exibidos</p>
      <dl className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
        <div><dt className="inline">Confirmados: </dt><dd className="inline font-semibold">{visibleSettlementMoney(visibleTotals.confirmed)}</dd></div>
        <div><dt className="inline">Aguardando confirmação: </dt><dd className="inline font-semibold">{visibleSettlementMoney(visibleTotals.pending)}</dd></div>
      </dl>
      <p className="mt-1 text-gray-600">Soma apenas desta página com os filtros atuais. Não é o saldo do grupo; recusados e cancelados não entram na soma.</p>
    </div>}
    {!loading&&(!historyError||staleRead)&&data&&visibleRecords.map(record=>{
      const registeredTime = 'created_at' in record ? settlementDecisionTime(record.created_at) : null;
      const decisionTime = record.status !== 'pending' && 'decided_at' in record ? settlementDecisionTime(record.decided_at) : null;
      return <article key={record.id} className="space-y-2 rounded-lg border border-gray-200 p-4">
        <h3 className="break-words font-semibold">Acerto de {settlementMoney(record.amount_cents)} · {statusLabel[record.status]}</h3>
        <dl className="grid gap-1 break-words text-sm">
          <div><dt className="inline font-medium">{record.status==='confirmed'?'Quem pagou: ':'Pagador informado: '}</dt><dd className="inline">{name(record.from_user_id)}</dd></div>
          <div><dt className="inline font-medium">{record.status==='confirmed'?'Quem recebeu: ':'Recebedor informado: '}</dt><dd className="inline">{name(record.to_user_id)}</dd></div>
          <div><dt className="inline font-medium">Data informada do pagamento: </dt><dd className="inline"><time dateTime={record.paid_on}>{dateLabel(record.paid_on)}</time></dd></div>
        </dl>
        {registeredTime&&<p className="text-sm text-gray-700">Informado no Divvy em <time dateTime={registeredTime.raw}>{registeredTime.label}</time> (Brasília)</p>}
        {decisionTime&&<p className="text-sm text-gray-700">Decisão registrada em <time dateTime={decisionTime.raw}>{decisionTime.label}</time> (Brasília)</p>}
        {record.status==='pending'&&<p className="break-words text-sm text-gray-700">{pendingPaymentMessage(record.from_user_id,record.to_user_id,data.currentUser,name(record.to_user_id))}</p>}
        {!archived&&!staleRead&&record.status==='pending'&&(record.to_user_id===data.currentUser || record.from_user_id===data.currentUser)&&(
          review?.record.id===record.id ? !changedDecision && (
            <div role="group" aria-labelledby={decisionReviewTitle} className="space-y-2"
              onKeyDown={event=>{if(event.key==='Escape'&&!busy&&!locked.current){event.preventDefault();leaveDecision();}}}>
              <h4 id={decisionReviewTitle} ref={decisionReviewHeading} tabIndex={-1} className="break-words text-sm font-semibold">Revisar acerto de {settlementMoney(record.amount_cents)}: de {name(record.from_user_id)} para {name(record.to_user_id)}</h4>
              <p className="text-sm">Data informada do pagamento: <time dateTime={record.paid_on}>{dateLabel(record.paid_on)}</time>.</p>
              <p className="text-sm">{review.status==='confirmed'?'Somente o valor deste pagamento será considerado no saldo geral.':review.status==='rejected'?'O acerto será recusado sem confirmar o recebimento.':'O registro do acerto será cancelado no histórico.'}</p>
              <div className="flex flex-wrap gap-2">
                <button type="button" className={button} disabled={writingBlocked} onClick={()=>void decision(record.id,review.status)}>
                  {review.status==='confirmed'?'Confirmar recebimento agora':review.status==='rejected'?'Confirmar recusa':'Confirmar cancelamento'}
                </button>
                <button type="button" className={button} disabled={busy} onClick={leaveDecision}>Voltar sem alterar</button>
              </div>
            </div>
          ) : record.to_user_id===data.currentUser ? (
            <div className="flex flex-wrap gap-2">
              <button type="button" className={button} disabled={writingBlocked} ref={decisionButton(record.id,'confirmed')} onClick={()=>startDecision(record,'confirmed')}>Confirmar recebimento</button>
              <button type="button" className={button} disabled={writingBlocked} ref={decisionButton(record.id,'rejected')} onClick={()=>startDecision(record,'rejected')}>Recusar</button>
            </div>
          ) : (
            <button type="button" className={button} disabled={writingBlocked} ref={decisionButton(record.id,'withdrawn')} onClick={()=>startDecision(record,'withdrawn')}>Cancelar registro</button>
          )
        )}
      </article>;
    })}
    <p className="text-sm text-gray-600">A ordenação acima atua só na página exibida. Avance para carregar outros registros.</p>
    <nav aria-label="Páginas do histórico de acertos" className="flex flex-wrap items-center gap-2">
      {pages.length>1&&<button type="button" className={button} disabled={busy||loading}
        onClick={()=>{setLoading(true);setReview(null);setPages([null]);}}>Voltar à primeira página</button>}
      <button type="button" className={button} disabled={loading||busy||pages.length===1}
        onClick={()=>{setLoading(true);setReview(null);setPages(p=>p.slice(0,-1));}}>Anteriores</button>
      <span className="text-sm" aria-live="polite" aria-atomic="true">Página {pages.length}</span>
      <button type="button" className={button} disabled={loading||busy||!!historyError||!data?.nextCursor}
        onClick={()=>{if(data?.nextCursor){const cursor=data.nextCursor;setLoading(true);setReview(null);setPages(p=>[...p,cursor]);}}}>Próxima página</button>
    </nav>
  </section>;
}
