'use client';

import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { SettlementProposal } from './SettlementProposal';
import { balancesPayload } from '@/lib/financialPanelState';
import { balanceCalculatedAt, balancePresentation } from '@/lib/balancePresentation';
import type { SettlementTransfer } from '@/lib/settlement';

type BalancesPanelProps = {
  divvyId: string;
};

type BalancesResponse = {
  member_balances?: Array<{
    user_id: string;
    full_name: string;
    email: string;
    role: string;
    total_paid: number;
    total_owes: number;
    net_balance: number;
    balance_amount: number;
    confirmed_adjustment?: number;
    color: string;
  }>;
  total_expenses?: number;
  calculation_date?: string;
  settlement?: {basis:'expenses_only'|'confirmed_payments';currency:'BRL';transfers:SettlementTransfer[];pendingCount?:number};

  balances?: Array<{ userId: string; paid: number; owed: number; balance: number }>;
};

export function BalancesPanel({ divvyId }: BalancesPanelProps) {
  const [data, setData] = useState<BalancesResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const params = useSearchParams();
  const from = params.get('from') || '';
  const to = params.get('to') || '';
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [loadedKey, setLoadedKey] = useState('');
  const key = [divvyId,from,to].join('|');
  useEffect(() => {
    const controller = new AbortController();
    setError('');
    setLoading(true);
    if (!divvyId) return () => controller.abort();

    async function load() {
      const q = new URLSearchParams();
      if (from) q.set('from', from);
      if (to) q.set('to', to);

      const res = await fetch(`/api/groups/${divvyId}/balances?${q.toString()}`, { signal:controller.signal });
      const payload = await res.json().catch(() => null);
      if (controller.signal.aborted) return;
      setLoadedKey(key);
      const body = balancesPayload(payload) as BalancesResponse | null;
      if (!res.ok || !body) {
        const message = payload?.message ?? payload?.error;
        setError(typeof message === 'string' && message.trim() ? message : 'Não foi possível consultar os saldos.');
        setLoading(false);
        return;
      }
      setData(body);
      setLoading(false);
    }

    load().catch(() => {
      if (!controller.signal.aborted) {
        setLoadedKey(key);
        setError('Falha ao consultar os saldos.');
        setLoading(false);
      }
    });
    return () => controller.abort();
  }, [divvyId, from, to, key, retry]);

  if (loading || loadedKey !== key) {
    return <div role="status">Carregando saldos…</div>;
  }

  if (error) return <div className="space-y-2">
    <p role="alert">{error}</p>
    <button type="button" className="rounded border border-gray-300 px-3 py-2 text-sm"
      onClick={() => { setLoading(true); setRetry(n => n + 1); }}>Tentar novamente</button>
  </div>;
  if (!data) {
    return <div className="text-sm text-gray-500">Carregando...</div>;
  }

  const members =
    data.member_balances ??
    data.balances?.map((b) => ({
      user_id: b.userId,
      full_name: b.userId.slice(0, 8),
      email: '',
      role: 'member',
      total_paid: b.paid,
      total_owes: b.owed,
      net_balance: b.balance,
      balance_amount: b.balance,
      confirmed_adjustment: 0,
      color: b.balance > 0 ? 'green' : b.balance < 0 ? 'red' : 'gray',
    })) ??
    [];

  const { period, scope } = balancePresentation(from, to, data.settlement?.basis);
  const calculatedAt = balanceCalculatedAt(data.calculation_date);

  return (
    <div className="space-y-4">
      <div className="space-y-1 text-sm text-gray-700 mb-4">
        <p>{members.length} {members.length === 1 ? 'participante' : 'participantes'} · Período: {period}</p>
        <p>{scope}</p>
      </div>

      {data.settlement?.currency === 'BRL' && (
        <SettlementProposal key={key} transfers={data.settlement.transfers} members={members}
          from={from} to={to} calculatedAt={data.calculation_date} basis={data.settlement.basis} pendingCount={data.settlement.pendingCount} />
      )}

      <div className="space-y-2">
        {members.map((member) => (
          <div
            key={member.user_id}
            className={`p-4 rounded-lg border ${
              member.net_balance > 0
                ? 'bg-green-50 border-green-200'
                : member.net_balance < 0
                  ? 'bg-red-50 border-red-200'
                  : 'bg-gray-50 border-gray-200'
            }`}
          >
            <div className="flex justify-between items-center">
              <div>
                <div className="font-medium text-gray-900">{member.full_name}</div>
                {member.email ? <div className="text-sm text-gray-500">{member.email}</div> : null}
                <div className="text-xs text-gray-400">Função: {member.role}</div>
              </div>
              <div
                className={`text-right font-bold ${
                  member.net_balance > 0
                    ? 'text-green-600'
                    : member.net_balance < 0
                      ? 'text-red-600'
                      : 'text-gray-600'
                }`}
              >
                <div>
                  {member.net_balance > 0 ? 'Crédito' : member.net_balance < 0 ? 'Débito' : 'Saldo zero'}
                </div>
                <div className="text-lg">R$ {Math.abs(member.net_balance).toFixed(2)}</div>
                <div className="text-sm">Pagou: R$ {member.total_paid.toFixed(2)}</div>
                <div className="text-sm">Parcela: R$ {member.total_owes.toFixed(2)}</div>
                {!!member.confirmed_adjustment&&<div className="text-sm">Acertos no saldo: {member.confirmed_adjustment>0?'+':'−'}R$ {Math.abs(member.confirmed_adjustment).toFixed(2)}</div>}
              </div>
            </div>
          </div>
        ))}
      </div>

      {calculatedAt ? (
        <div className="text-xs text-gray-400 mt-4">
          Última atualização: {calculatedAt}
        </div>
      ) : null}
    </div>
  );
}