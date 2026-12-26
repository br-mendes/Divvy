'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { balanceReadIssue } from '@/lib/divvyPaymentReviewView';
import { SettlementProposal } from './SettlementProposal';
import { countBalanceKinds, searchBalanceParticipants } from '@/lib/balanceParticipantView';
import { readGroupPeriodQuery } from '@/lib/groupPeriod';
import { readBalanceListing } from '@/lib/balanceListing';
import { orderBalanceRows, unfilteredBalanceQuery, type BalanceSort } from '@/lib/balancePanelView';
import { balanceCalculatedAt, balancePresentation, balanceCurrency, filterBalanceMembers, type BalanceFilter } from '@/lib/balancePresentation';

type BalancesPanelProps = {
  divvyId: string;
};

export function BalancesPanel({ divvyId }: BalancesPanelProps) {
  const [data, setData] = useState<ReturnType<typeof readBalanceListing>>(null);
  const [loading, setLoading] = useState(true);

  const params = useSearchParams();
  const {from,to,issue:periodIssue}=readGroupPeriodQuery(params);
  const [error, setError] = useState<ReturnType<typeof balanceReadIssue>|null>(null);
  const [balanceFilter, setBalanceFilter] = useState<BalanceFilter>('all');
  const [balanceSort, setBalanceSort] = useState<BalanceSort>('original');
  const [memberQuery, setMemberQuery] = useState('');
  const [retry, setRetry] = useState(0);
  const [loadedKey, setLoadedKey] = useState('');
  const key = [divvyId,from,to].join('|');
  useEffect(() => {
    const controller = new AbortController();
    setError(null);
    setLoading(true);
    if (!divvyId || periodIssue) return () => controller.abort();

    async function load() {
      const q = new URLSearchParams();
      if (from) q.set('from', from);
      if (to) q.set('to', to);

      const res = await fetch(`/api/groups/${divvyId}/balances?${q.toString()}`, { cache: 'no-store', signal: controller.signal });
      const payload = await res.json().catch(() => null);
      if (controller.signal.aborted) return;
      setLoadedKey(key);
      const body = readBalanceListing(payload, divvyId);
      if (!res.ok || !body) {
        setData(null);
        setError(balanceReadIssue(res.status));
        setLoading(false);
        return;
      }
      setData(body);
      setLoading(false);
    }

    load().catch(() => {
      if (!controller.signal.aborted) {
        setLoadedKey(key);
        setData(null);
        setError(balanceReadIssue());
        setLoading(false);
      }
    });
    return () => controller.abort();
  }, [divvyId, from, to, key, retry, periodIssue]);

  function reloadBalances() {
    setLoading(true);
    setRetry(n => n + 1);
  }

  if (periodIssue) return <p className="text-sm text-red-700">Os saldos não foram carregados. <a className="underline" href="#filtro-periodo">Corrigir o período</a>.</p>;

  if (loading || loadedKey !== key) {
    return <div role="status">Carregando saldos…</div>;
  }

  if (error) return <div className="space-y-2">
    <p role="alert">{error==='session'?'Sua sessão não está disponível. Entre novamente e atualize os saldos.'
      : error==='access'?'Os saldos deste grupo não estão disponíveis para esta conta.'
      : error==='invalid'?'Os saldos recebidos estão incompletos. Tente carregar novamente.'
      : 'Não foi possível consultar os saldos. Tente novamente.'}</p>
    {error==='session'&&<Link href="/auth/login" target="_blank" rel="noopener" className="block underline">Abrir login em outra guia</Link>}
    <button type="button" className="rounded border border-gray-300 px-3 py-2 text-sm"
      onClick={reloadBalances}>Tentar novamente</button>
  </div>;
  if (!data) {
    return <div className="text-sm text-gray-500">Carregando...</div>;
  }

  const { members, totalExpenses, calculatedAt: timestamp, settlement } = data;
  const matchingMembers = searchBalanceParticipants(members, memberQuery);
  const kinds = countBalanceKinds(matchingMembers);
  const visible = orderBalanceRows(filterBalanceMembers(matchingMembers, balanceFilter), balanceSort);
  const { period, scope } = balancePresentation(from, to, settlement.basis);
  const calculatedAt = balanceCalculatedAt(timestamp);
  const hasMemberFilters = Boolean(memberQuery.trim()) || balanceFilter !== 'all';

  return (
    <div className="space-y-4">
      <div className="space-y-1 text-sm text-gray-700 mb-4">
        <p>{members.length} {members.length === 1 ? 'participante' : 'participantes'} · Período: {period}</p>
        <p>{scope} {totalExpenses} {totalExpenses === 1 ? 'despesa considerada' : 'despesas consideradas'}.</p>
        {(from || to) && <Link href={unfilteredBalanceQuery(params.toString())} scroll={false}
          className="inline-block font-medium text-blue-800 underline">
          Ver saldo geral sem filtro de período
        </Link>}
      </div>

      <div className="flex flex-wrap items-center gap-3 text-sm">
        <button type="button" className="rounded border border-gray-300 px-3 py-2 font-medium"
          onClick={reloadBalances}>Atualizar saldos</button>
        {settlement.basis === 'confirmed_payments' && (
          <Link href={settlement.pendingCount?"?tab=payments&paymentView=pending":"?tab=payments"} className="font-medium text-blue-800 underline">
            {settlement.pendingCount ? 'Conferir pagamentos pendentes' : 'Ver pagamentos do grupo'}
          </Link>
        )}
      </div>

      <SettlementProposal key={key} transfers={settlement.transfers} members={members}
        from={from} to={to} calculatedAt={timestamp} basis={settlement.basis} pendingCount={settlement.pendingCount} historicalOnly={settlement.historicalOnly} />

      {members.length > 0 && <div className="space-y-1">
        <div className="flex flex-wrap gap-4">
          <label className="block text-sm font-medium">Buscar participante
            <input type="search" className="mt-1 block w-full rounded border px-3 py-2"
              placeholder="Nome ou e-mail" value={memberQuery} onChange={event => setMemberQuery(event.currentTarget.value)} />
          </label>
          <label className="block text-sm font-medium">Filtrar participantes por saldo
            <select className="mt-1 block w-full rounded border px-3 py-2" value={balanceFilter}
              onChange={event => setBalanceFilter(event.currentTarget.value as BalanceFilter)}>
              <option value="all">Todos ({matchingMembers.length})</option>
              <option value="credit">Créditos ({kinds.credit})</option>
              <option value="debit">Débitos ({kinds.debit})</option>
              <option value="zero">Saldo zero ({kinds.zero})</option>
            </select>
          </label>
          <label className="block text-sm font-medium">Ordenar participantes
            <select className="mt-1 block w-full rounded border px-3 py-2" value={balanceSort}
              onChange={event => setBalanceSort(event.currentTarget.value as BalanceSort)}>
              <option value="original">Ordem do grupo</option>
              <option value="amount">Maior valor de saldo</option>
              <option value="name">Nome (A–Z)</option>
            </select>
          </label>
        </div>
        <p role="status" className="text-sm text-gray-600">{visible.length} de {members.length} participantes exibidos. A busca, o filtro e a ordem não mudam o cálculo nem a sugestão de acerto.</p>
        {!visible.length && <div className="text-sm">
          <p>{matchingMembers.length ? 'Nenhum participante com este tipo de saldo.' : 'Nenhum participante encontrado para esta busca.'}</p>
        </div>}
        {hasMemberFilters && <button type="button" className="min-h-10 text-sm font-medium text-blue-800 underline"
          onClick={() => { setMemberQuery(''); setBalanceFilter('all'); }}>Limpar busca e filtro de saldo</button>}
      </div>}
      {members.length === 0 && <p role="status" className="rounded border p-3 text-sm text-gray-700">
        Não há participantes para exibir saldos neste grupo.
      </p>}
      {visible.length > 0 && <ul aria-label="Saldos por participante" className="space-y-2">
        {visible.map((member) => (
          <li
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
                <h3 className="font-medium text-gray-900">{member.full_name}</h3>
                {member.email ? <div className="break-all text-sm text-gray-500">{member.email}</div> : null}
                {member.former && <div className="text-xs text-gray-500">Ex-integrante · somente histórico</div>}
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
                <dl>
                  <div>
                    <dt>{member.net_balance > 0 ? 'Crédito' : member.net_balance < 0 ? 'Débito' : 'Saldo zero'}</dt>
                    <dd className="text-lg">{balanceCurrency(Math.abs(member.net_balance))}</dd>
                  </div>
                  <div className="text-sm">
                    <dt className="inline">Pagou em despesas: </dt>
                    <dd className="inline">{balanceCurrency(member.total_paid)}</dd>
                  </div>
                  <div className="text-sm">
                    <dt className="inline">Parte no rateio: </dt>
                    <dd className="inline">{balanceCurrency(member.total_owes)}</dd>
                  </div>
                  {settlement.basis === 'confirmed_payments' && !!member.confirmed_adjustment && (
                    <div className="text-sm">
                      <dt className="inline">Ajuste por acertos confirmados: </dt>
                      <dd className="inline">{member.confirmed_adjustment > 0 ? '+' : '−'}{balanceCurrency(Math.abs(member.confirmed_adjustment))}</dd>
                    </div>
                  )}
                </dl>
              </div>
            </div>
          </li>
        ))}
      </ul>}

      {calculatedAt ? (
        <div className="text-xs text-gray-400 mt-4">
          Última atualização: {calculatedAt}
        </div>
      ) : null}
    </div>
  );
}