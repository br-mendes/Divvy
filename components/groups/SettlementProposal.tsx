'use client';

import Link from 'next/link';
import { visibleSettlementMoney } from '@/lib/settlementVisibleHistory';
import { useEffect, useId, useRef, useState } from 'react';
import { balanceCalculatedAt, balancePresentation } from '@/lib/balancePresentation';
import { settlementClipboardText, tryCopySettlement } from '@/lib/settlementClipboard';
import { settlementMoney, type SettlementTransfer } from '@/lib/settlement';

type Props = {
  transfers: SettlementTransfer[];
  members: Array<{user_id:string; full_name:string}>;
  from: string;
  to: string;
  calculatedAt?: string;
  basis: 'expenses_only'|'confirmed_payments';
  pendingCount?: number;
  historicalOnly?: true;
};

export function SettlementProposal({transfers,members,from,to,calculatedAt,basis,pendingCount,historicalOnly}: Props) {
  const [show,setShow] = useState(false);
  const [participant,setParticipant]=useState('');
  const [copyState,setCopyState] = useState<'idle'|'pending'|'copied'|'manual'>('idle');
  const copyAttempt = useRef(0);
  const copyFallback=useRef<HTMLTextAreaElement>(null);
  const [manualText,setManualText]=useState('');
  useEffect(()=>{if(copyState==='manual')copyFallback.current?.focus();},[copyState]);
  const id = useId();
  const titleId = id + '-title';
  const breakdownId = id + '-breakdown';
  const textId = id + '-copy-text';
  const nameById = new Map<string,string>();
  const counts = new Map<string,number>();
  for (const m of members) counts.set(m.full_name,(counts.get(m.full_name)??0)+1);
  for (const m of members) nameById.set(m.user_id,counts.get(m.full_name)===1 ? m.full_name : `${m.full_name} (${m.user_id.slice(0,8)})`);
  const label = (id: string) => nameById.get(id) ?? id.slice(0,8);
  const { period, scope } = balancePresentation(from, to, basis);
  const calculatedLabel = balanceCalculatedAt(calculatedAt);
  const disclaimer = scope + (historicalOnly
    ? ' Cálculo histórico com ex-integrantes: apenas informativo. Não realize transferências com base nele.'
    : ' Confira antes de transferir. Nenhum pagamento é enviado ou registrado por esta sugestão.');
  const lines = transfers.map(t => historicalOnly
    ? `${label(t.fromUserId)} → ${label(t.toUserId)}: ${settlementMoney(t.amountCents)}`
    : `${label(t.fromUserId)} paga ${settlementMoney(t.amountCents)} a ${label(t.toUserId)}`);

  const participants=[...new Set(transfers.flatMap(t=>[t.fromUserId,t.toUserId]))];
  const shownParticipant=participants.includes(participant)?participant:'';
  const visible=transfers.map((transfer,i)=>({transfer,line:lines[i]}))
    .filter(({transfer})=>!shownParticipant||transfer.fromUserId===shownParticipant||transfer.toUserId===shownParticipant);
  const total=transfers.reduce((sum,t)=>sum+BigInt(t.amountCents),0n);
  const copyText = settlementClipboardText(period,disclaimer,lines);

  async function copy(target:'all'|'shown') {
    if (historicalOnly) return;
    const attempt = ++copyAttempt.current;
    setCopyState('pending');
    const text=target==='all' ? copyText : settlementClipboardText(period, disclaimer+' Cópia filtrada para '+label(shownParticipant)+'.',visible.map(item=>item.line));
    setManualText(text);
    let copied = false;
    try { copied = await tryCopySettlement(text,navigator.clipboard); } catch { /* browser blocks clipboard access */ }
    if (attempt === copyAttempt.current) setCopyState(copied ? 'copied' : 'manual');
  }

  return (
    <section className="space-y-3 rounded-lg border border-gray-200 bg-white p-4 text-gray-900" aria-labelledby={titleId}>
      <h2 id={titleId} className="text-base font-semibold">{historicalOnly ? 'Conciliação histórica' : 'Sugestão de liquidação'}</h2>
      <p className="text-sm text-gray-700">{disclaimer}</p>
      <p className="text-sm text-gray-600">Período: {period}.</p>
      {basis==='confirmed_payments'&&!!pendingCount&&<p className="text-sm font-medium text-amber-800">{pendingCount} {pendingCount===1?'acerto pendente não incluído':'acertos pendentes não incluídos'}.</p>}
      {transfers.length>0&&<p className="text-sm">{historicalOnly ? 'Total do cálculo histórico:' : 'Total da sugestão:'} <strong>{visibleSettlementMoney(total)}</strong> em {transfers.length} {transfers.length===1?'transferência':'transferências'}.</p>}
      <button type="button" aria-expanded={show} aria-controls={breakdownId}
        className="rounded border border-gray-300 px-3 py-2 text-sm font-medium focus-visible:outline focus-visible:outline-2"
        onClick={() => { setShow(v=>!v); ++copyAttempt.current; setCopyState('idle'); }}>
        {historicalOnly ? (show ? 'Ocultar cálculo histórico' : 'Ver cálculo histórico') : (show ? 'Ocultar sugestão' : 'Ver sugestão')}
      </button>
      <div id={breakdownId} hidden={!show}>
        {transfers.length ? (
          <>
            {participants.length>1&&<div className="mb-2">
              <label htmlFor={id+'-participant'} className="block text-sm font-medium">{historicalOnly ? 'Participante no cálculo histórico' : 'Participante na sugestão'}</label>
              <select id={id+'-participant'} className="rounded border px-3 py-2" value={shownParticipant}
                onChange={event=>{setParticipant(event.currentTarget.value);++copyAttempt.current;setCopyState('idle');}}>
                <option value="">Todos</option>
                {participants.map(person=><option key={person} value={person}>{label(person)}</option>)}
              </select>
              {shownParticipant&&<p role="status" className="text-sm">Exibindo {visible.length} de {transfers.length}. {!historicalOnly && 'Escolha se quer copiar toda a sugestão ou somente o que aparece aqui.'}</p>}
            </div>}
            <ul className="mb-3 space-y-1" aria-label={historicalOnly ? 'Conciliação histórica' : 'Transferências sugeridas'}>
              {visible.map(({transfer:t,line}) => <li key={t.fromUserId+':'+t.toUserId} className="break-words rounded bg-gray-50 p-2 text-sm">{line}</li>)}
            </ul>
            {!historicalOnly && <>
            <button type="button" onClick={() => void copy('all')} disabled={copyState==='pending'}
              className="rounded border border-gray-300 px-3 py-2 text-sm disabled:opacity-50">
              {copyState==='pending' ? 'Copiando…' : 'Copiar sugestão'}
            </button>
            {shownParticipant&&<button type="button" onClick={()=>void copy('shown')} disabled={copyState==='pending'}
              className="ml-2 rounded border border-gray-300 px-3 py-2 text-sm disabled:opacity-50">Copiar sugestões exibidas</button>}
            <p className="text-sm" role="status">
              {copyState==='copied' ? 'Sugestão copiada.'
                : copyState==='manual' ? 'A cópia automática não está disponível. Selecione o texto abaixo e copie manualmente.' : ''}
            </p>
            {copyState==='manual' && (
              <div className="mt-2 space-y-1">
                <label className="block text-sm font-medium" htmlFor={textId}>Texto da cópia solicitada</label>
                <textarea id={textId} ref={copyFallback} value={manualText} readOnly rows={5} onFocus={event=>event.currentTarget.select()}
                  className="w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm" />
              </div>
            )}
            </>}
          </>
        ) : <div className="space-y-1 text-sm">
          <p>Nenhuma transferência sugerida para este período.</p>
          {basis==='confirmed_payments'&&!!pendingCount&&<p>Ainda há pagamentos a confirmar. A falta de sugestões não significa que o grupo pode ser concluído.{' '}
            <Link href="?tab=payments&paymentView=pending" className="underline">Conferir pagamentos pendentes</Link>
          </p>}
        </div>}
        {calculatedLabel && <p className="mt-2 text-xs text-gray-600">Calculado em {calculatedLabel}.</p>}
      </div>
    </section>
  );
}
