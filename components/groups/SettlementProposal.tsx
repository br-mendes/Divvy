'use client';

import { useId, useRef, useState } from 'react';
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
};

export function SettlementProposal({transfers,members,from,to,calculatedAt,basis,pendingCount}: Props) {
  const [show,setShow] = useState(false);
  const [copyState,setCopyState] = useState<'idle'|'pending'|'copied'|'manual'>('idle');
  const copyAttempt = useRef(0);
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
  const disclaimer = scope + ' Confira antes de transferir. Nenhum pagamento é enviado ou registrado por esta sugestão.';
  const lines = transfers.map(t => `${label(t.fromUserId)} paga ${settlementMoney(t.amountCents)} a ${label(t.toUserId)}`);

  const copyText = settlementClipboardText(period,disclaimer,lines);

  async function copy() {
    const attempt = ++copyAttempt.current;
    setCopyState('pending');
    let copied = false;
    try { copied = await tryCopySettlement(copyText,navigator.clipboard); } catch { /* browser blocks clipboard access */ }
    if (attempt === copyAttempt.current) setCopyState(copied ? 'copied' : 'manual');
  }

  return (
    <section className="space-y-3 rounded-lg border border-gray-200 bg-white p-4 text-gray-900" aria-labelledby={titleId}>
      <h2 id={titleId} className="text-base font-semibold">Sugestão de liquidação</h2>
      <p className="text-sm text-gray-700">{disclaimer}</p>
      <p className="text-sm text-gray-600">Período: {period}.</p>
      {basis==='confirmed_payments'&&!!pendingCount&&<p className="text-sm font-medium text-amber-800">{pendingCount} {pendingCount===1?'acerto pendente não incluído':'acertos pendentes não incluídos'}.</p>}
      <button type="button" aria-expanded={show} aria-controls={breakdownId}
        className="rounded border border-gray-300 px-3 py-2 text-sm font-medium focus-visible:outline focus-visible:outline-2"
        onClick={() => { setShow(v=>!v); ++copyAttempt.current; setCopyState('idle'); }}>
        {show ? 'Ocultar sugestão' : 'Ver sugestão'}
      </button>
      <div id={breakdownId} hidden={!show}>
        {transfers.length ? (
          <>
            <ul className="mb-3 space-y-1" aria-label="Transferências sugeridas">
              {transfers.map((t,i) => <li key={t.fromUserId+':'+t.toUserId} className="break-words rounded bg-gray-50 p-2 text-sm">{lines[i]}</li>)}
            </ul>
            <button type="button" onClick={() => void copy()} disabled={copyState==='pending'}
              className="rounded border border-gray-300 px-3 py-2 text-sm disabled:opacity-50">
              {copyState==='pending' ? 'Copiando…' : 'Copiar sugestão'}
            </button>
            <p className="text-sm" role="status">
              {copyState==='copied' ? 'Sugestão copiada.'
                : copyState==='manual' ? 'A cópia automática não está disponível. Selecione o texto abaixo e copie manualmente.' : ''}
            </p>
            {copyState==='manual' && (
              <div className="mt-2 space-y-1">
                <label className="block text-sm font-medium" htmlFor={textId}>Texto completo da sugestão</label>
                <textarea id={textId} value={copyText} readOnly rows={5} onFocus={event=>event.currentTarget.select()}
                  className="w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm" />
              </div>
            )}
          </>
        ) : <p className="text-sm">Nenhuma transferência sugerida para este período.</p>}
        {calculatedLabel && <p className="mt-2 text-xs text-gray-600">Calculado em {calculatedLabel}.</p>}
      </div>
    </section>
  );
}
