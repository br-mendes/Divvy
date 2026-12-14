'use client';

import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { SettlementProposal } from './SettlementProposal';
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
  const [loadedKey, setLoadedKey] = useState('');
  const key = [divvyId,from,to].join('|');
  useEffect(() => {
    let active = true;
    setError('');
    setLoading(true);
    if (!divvyId) return;

    async function load() {
      const q = new URLSearchParams();
      if (from) q.set('from', from);
      if (to) q.set('to', to);

      const res = await fetch(`/api/groups/${divvyId}/balances?${q.toString()}`);
      const payload = await res.json();
      if (!active) return;
      setLoadedKey(key);
      if (!res.ok || !Array.isArray(payload?.member_balances)) {
        setError(payload?.message || 'Não foi possível consultar os saldos.');
        setLoading(false);
        return;
      }
      const body = (payload?.data ?? payload) as BalancesResponse;
      setData(body);
      setLoading(false);
    }

    load().catch(() => {
      if (active) {
        setLoadedKey(key);
        setError('Falha ao consultar os saldos. Recarregue a página.');
        setLoading(false);
      }
    });
    return () => { active = false; };
  }, [divvyId, from, to, key]);

  if (loading || loadedKey !== key) {
    return <div>Carregando...</div>;
  }

  if (error) return <p role="alert">{error}</p>;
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

  return (
    <div className="space-y-4">
      <div className="text-sm text-gray-500 mb-4">
        {members.length} participantes · {data.settlement?.basis==='confirmed_payments'
          ? 'Saldo geral em reais, após os acertos confirmados.'
          : 'Saldos das despesas em reais, sem descontar pagamentos.'}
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

      {data.calculation_date ? (
        <div className="text-xs text-gray-400 mt-4">
          Última atualização: {new Date(data.calculation_date).toLocaleString('pt-BR')}
        </div>
      ) : null}
    </div>
  );
}