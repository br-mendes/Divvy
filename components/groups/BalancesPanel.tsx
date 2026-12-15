'use client';

import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { SettlementProposal } from './SettlementProposal';
import { readBalanceListing } from '@/lib/balanceListing';
import { balanceCalculatedAt, balancePresentation, balanceCurrency, filterBalanceMembers, type BalanceFilter } from '@/lib/balancePresentation';

type BalancesPanelProps = {
  divvyId: string;
};

export function BalancesPanel({ divvyId }: BalancesPanelProps) {
  const [data, setData] = useState<ReturnType<typeof readBalanceListing>>(null);
  const [loading, setLoading] = useState(true);

  const params = useSearchParams();
  const from = params.get('from') || '';
  const to = params.get('to') || '';
  const [error, setError] = useState('');
  const [balanceFilter, setBalanceFilter] = useState<BalanceFilter>('all');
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
      const body = readBalanceListing(payload, divvyId);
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

  const { members, totalExpenses, calculatedAt: timestamp, settlement } = data;
  const visible = filterBalanceMembers(members, balanceFilter);
  const { period, scope } = balancePresentation(from, to, settlement.basis);
  const calculatedAt = balanceCalculatedAt(timestamp);

  return (
    <div className="space-y-4">
      <div className="space-y-1 text-sm text-gray-700 mb-4">
        <p>{members.length} {members.length === 1 ? 'participante' : 'participantes'} · Período: {period}</p>
        <p>{scope} {totalExpenses} {totalExpenses === 1 ? 'despesa considerada' : 'despesas consideradas'}.</p>
      </div>

      <SettlementProposal key={key} transfers={settlement.transfers} members={members}
        from={from} to={to} calculatedAt={timestamp} basis={settlement.basis} pendingCount={settlement.pendingCount} />

      {members.length > 0 && <div className="space-y-1">
        <label className="block max-w-xs text-sm font-medium">Filtrar participantes por saldo
          <select className="mt-1 block w-full rounded border px-3 py-2" value={balanceFilter}
            onChange={event => setBalanceFilter(event.currentTarget.value as BalanceFilter)}>
            <option value="all">Todos</option><option value="credit">Créditos</option><option value="debit">Débitos</option><option value="zero">Saldo zero</option>
          </select>
        </label>
        <p role="status" className="text-sm text-gray-600">{visible.length} de {members.length} participantes exibidos. O cálculo e a sugestão de acerto não mudam.</p>
        {!visible.length && <div className="text-sm">
          <p>Nenhum participante com este tipo de saldo.</p>
          <button type="button" className="underline" onClick={()=>setBalanceFilter('all')}>Mostrar todos os saldos</button>
        </div>}
      </div>}
      <div className="space-y-2">
        {visible.map((member) => (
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
            <div className="flex flex-wrap justify-between items-center gap-3">
              <div>
                <div className="font-medium text-gray-900">{member.full_name}</div>
                {member.email ? <div className="break-all text-sm text-gray-500">{member.email}</div> : null}
                {member.role && <div className="text-xs text-gray-500">Função: {member.role}</div>}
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
                <div className="text-lg">{balanceCurrency(Math.abs(member.net_balance))}</div>
                <div className="text-sm">Pagou: {balanceCurrency(member.total_paid)}</div>
                <div className="text-sm">Parcela: {balanceCurrency(member.total_owes)}</div>
                {!!member.confirmed_adjustment&&<div className="text-sm">Acertos no saldo: {member.confirmed_adjustment>0?'+':'−'}{balanceCurrency(Math.abs(member.confirmed_adjustment))}</div>}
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