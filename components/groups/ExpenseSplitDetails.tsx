'use client';

import { useId, useState } from 'react';
import { settlementMoney } from '@/lib/settlement';
import { hundredths } from '@/lib/splits';
import { validExpenseSplits, type ExpenseSplit } from '@/lib/expenseSplitDetails';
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
  const group = encodeURIComponent(groupId), expense = encodeURIComponent(expenseId);
  const { state, reload } = useCollectionRead<ExpenseSplit>(
    open ? `/api/groups/${group}/expenses/${expense}/splits` : null,
    'splits', undefined, { divvyId: groupId, expenseId },
  );
  const rows = state.kind === 'ready' ? validExpenseSplits(state.rows) : null;
  const total = rows?.reduce((sum, row) => sum + row.amount_cents, 0) ?? 0;
  const expected = hundredths(amount);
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
            <dl className="space-y-1">
              {rows.map((row, index) => (
                <div key={row.userid} className="flex justify-between gap-4">
                  <dt className="min-w-0 break-all">{names.get(row.userid) ?? `Integrante ${index + 1}`}</dt>
                  <dd className="shrink-0 tabular-nums">{settlementMoney(row.amount_cents)}</dd>
                </div>
              ))}
              <div className="flex justify-between gap-4 border-t pt-1 font-medium">
                <dt>Total do rateio</dt><dd className="tabular-nums">{settlementMoney(total)}</dd>
              </div>
            </dl>
            {expected !== null && total !== expected && (
              <p role="status">
                O total do rateio é diferente do valor listado ({settlementMoney(expected)}). Recarregue as despesas para conferir.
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
