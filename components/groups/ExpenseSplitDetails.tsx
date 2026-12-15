'use client';

import { useId, useState } from 'react';
import { settlementMoney } from '@/lib/settlement';
import { hundredths } from '@/lib/splits';
import { compareExpenseSplitTotal, expenseSplitPresentation, validExpenseSplits, type ExpenseSplit, type SplitOrder } from '@/lib/expenseSplitDetails';
import { useCollectionRead } from './useCollectionRead';

type ExpenseSplitDetailsProps = {
  groupId: string;
  expenseId: string;
  amount: number;
  names: ReadonlyMap<string, string>;
};

export function ExpenseSplitDetails(props: ExpenseSplitDetailsProps) {
  return <ScopedExpenseSplitDetails key={JSON.stringify([props.groupId, props.expenseId])} {...props} />;
}

function ScopedExpenseSplitDetails({ groupId, expenseId, amount, names }: ExpenseSplitDetailsProps) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [order, setOrder] = useState<SplitOrder>('saved');
  const group = encodeURIComponent(groupId), expense = encodeURIComponent(expenseId);
  const { state, reload } = useCollectionRead<ExpenseSplit>(
    open ? `/api/groups/${group}/expenses/${expense}/splits` : null,
    'splits', undefined, { divvyId: groupId, expenseId },
  );
  const rows = state.kind === 'ready' ? validExpenseSplits(state.rows) : null;
  const { entries, total } = expenseSplitPresentation(rows ?? [], names, order);
  const expected = hundredths(amount);
  const comparison = compareExpenseSplitTotal(total, expected);
  return (
    <div className="mt-3 border-t pt-2">
      <button type="button" className="text-sm underline" aria-expanded={open} aria-controls={id} onClick={() => setOpen((current) => !current)}>
        {open ? 'Ocultar rateio' : 'Ver rateio'}
      </button>
      <div id={id} hidden={!open} className="mt-2 space-y-2 text-sm">
        {open && (state.kind === 'loading' ? <p role="status">Carregando o rateio…</p> : state.kind === 'forbidden' ? (
          <p role="alert">Você não tem acesso ao rateio desta despesa.</p>
        ) : !rows ? (
          <p role="alert">Não foi possível consultar o rateio desta despesa.</p>
        ) : rows.length === 0 ? <p>Não há rateio registrado para esta despesa.</p> : (
          <>
            {entries.length > 1 && <label htmlFor={id + '-order'} className="flex flex-wrap items-center gap-2">
              Ordenar participantes do rateio
            </label>}
            {entries.length > 1 && <select id={id + '-order'} className="rounded border px-2 py-1" value={order}
              onChange={event => {
                const value = event.currentTarget.value;
                if (value === 'saved' || value === 'amount' || value === 'name') setOrder(value);
              }}>
              <option value="saved">Ordem do registro</option>
              <option value="amount">Maior valor</option>
              <option value="name">Nome (A–Z)</option>
            </select>}
            <p className="text-gray-600">Os percentuais são aproximados e representam a participação no total do rateio.</p>
            <dl className="space-y-1">
              {entries.map(row => (
                <div key={row.userid} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
                  <dt className="min-w-0 break-all">{row.label}</dt>
                  <dd className="tabular-nums">
                    {settlementMoney(row.amount_cents)} <span className="text-gray-600">· {(row.percentageHundredths / 100).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%</span>
                  </dd>
                </div>
              ))}
              <div className="flex justify-between gap-4 border-t pt-1 font-medium">
                <dt>Total do rateio</dt><dd className="tabular-nums">{settlementMoney(total)}</dd>
              </div>
              {expected !== null && comparison.kind !== 'unknown' && <div className="flex justify-between gap-4">
                <dt>Valor da despesa</dt><dd className="tabular-nums">{settlementMoney(expected)}</dd>
              </div>}
            </dl>
            {comparison.kind === 'equal' && <p role="status">O total do rateio confere com o valor da despesa.</p>}
            {(comparison.kind === 'short' || comparison.kind === 'over') && (
              <p role="status">
                O total do rateio está {settlementMoney(comparison.cents)} {comparison.kind === 'short' ? 'abaixo' : 'acima'} do valor da despesa. Recarregue as despesas para conferir.
              </p>
            )}
          </>
        ))}
        {open && state.kind !== 'forbidden' && (
          <button
            type="button"
            className="rounded border px-3 py-1 aria-disabled:opacity-60"
            aria-disabled={state.kind === 'loading'}
            onClick={() => { if (state.kind !== 'loading') reload(); }}
          >
            {state.kind !== 'loading' && !rows ? 'Tentar novamente' : 'Recarregar rateio'}
          </button>
        )}
      </div>
    </div>
  );
}
