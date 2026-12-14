'use client';

import { useState } from 'react';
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

const day = (s: string) => s.split('-').reverse().join('/');
export function SettlementProposal({transfers,members,from,to,calculatedAt,basis,pendingCount}: Props) {
  const [show,setShow] = useState(false);
  const [copyMessage,setCopyMessage] = useState('');
  const nameById = new Map<string,string>();
  const counts = new Map<string,number>();
  for (const m of members) counts.set(m.full_name,(counts.get(m.full_name)??0)+1);
  for (const m of members) nameById.set(m.user_id,counts.get(m.full_name)===1 ? m.full_name : `${m.full_name} (${m.user_id.slice(0,8)})`);
  const label = (id: string) => nameById.get(id) ?? id.slice(0,8);
  const period = from && to ? `${day(from)} a ${day(to)}` : from ? `Desde ${day(from)}` : to ? `Até ${day(to)}` : 'Todas as datas';
  const disclaimer = basis==='confirmed_payments'
    ? 'O cálculo desconta os acertos confirmados no Divvy. Registros pendentes ou pagamentos não informados não entram na conta. Confira antes de transferir.'
    : 'O cálculo usa as despesas do período e não desconta pagamentos já feitos. Confira antes de transferir. Nenhum pagamento é enviado ou registrado.';
  const lines = transfers.map(t => `${label(t.fromUserId)} paga ${settlementMoney(t.amountCents)} a ${label(t.toUserId)}`);

  async function copy() {
    try {
      await navigator.clipboard.writeText(['Sugestão de liquidação · '+period,disclaimer,...lines].join('\n'));
      setCopyMessage('Sugestão copiada.');
    } catch {
      setCopyMessage('Não foi possível copiar. Você pode selecionar o texto da lista.');
    }
  }
  return (
    <section className="space-y-3 rounded-lg border border-gray-200 bg-white p-4 text-gray-900" aria-labelledby="settlement-title">
      <h2 id="settlement-title" className="text-base font-semibold">Sugestão de liquidação</h2>
      <p className="text-sm text-gray-700">{disclaimer}</p>
      <p className="text-sm text-gray-600">Período: {period}.</p>
      {basis==='confirmed_payments'&&!!pendingCount&&<p className="text-sm font-medium text-amber-800">{pendingCount} {pendingCount===1?'acerto pendente não incluído':'acertos pendentes não incluídos'}.</p>}
      <button type="button" aria-expanded={show} aria-controls="settlement-breakdown"
        className="rounded border border-gray-300 px-3 py-2 text-sm font-medium focus-visible:outline focus-visible:outline-2"
        onClick={() => { setShow(v=>!v); setCopyMessage(''); }}>
        {show ? 'Ocultar sugestão' : 'Ver sugestão'}
      </button>
      <div id="settlement-breakdown" hidden={!show}>
        {transfers.length ? (
          <>
            <ul className="mb-3 space-y-1" aria-label="Transferências sugeridas">
              {transfers.map((t,i) => <li key={t.fromUserId+':'+t.toUserId} className="break-words rounded bg-gray-50 p-2 text-sm">{lines[i]}</li>)}
            </ul>
            <button type="button" onClick={() => void copy()} className="rounded border border-gray-300 px-3 py-2 text-sm">Copiar sugestão</button>
            {copyMessage && <p className="mt-2 text-sm" role="status">{copyMessage}</p>}
          </>
        ) : <p className="text-sm">Nenhuma transferência sugerida para este período.</p>}
        {calculatedAt && <p className="mt-2 text-xs text-gray-600">Calculado às {new Date(calculatedAt).toLocaleTimeString('pt-BR')}.</p>}
      </div>
    </section>
  );
}
