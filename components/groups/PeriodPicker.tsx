'use client';

import { useId, useMemo, useReducer, useState } from 'react';
import { useGroupPeriod } from '@/components/groups/useGroupPeriod';
import { groupLast30Days, groupMonthRange, validateGroupPeriod } from '@/lib/groupPeriod';

export function PeriodPicker() {
  const { from, to, setPeriod } = useGroupPeriod();
  const [reset, resetDraft] = useReducer((n: number) => n + 1, 0);

  const presets = useMemo(() => {
    const now = new Date();
    return [
      { label: 'Mês atual', ...groupMonthRange(0, now) },
      { label: 'Mês anterior', ...groupMonthRange(-1, now) },
      { label: 'Últimos 30 dias', ...groupLast30Days(now) },
      { label: 'Tudo', from: '', to: '' },
    ];
  }, []);

  return (
    <fieldset className="border rounded p-3 space-y-2">
      <legend className="px-1 font-semibold">Período</legend>
      <div className="flex flex-wrap gap-2">
        {presets.map((p) => (
          <button
            key={p.label}
            className="border rounded px-3 py-1 text-sm aria-pressed:bg-gray-900 aria-pressed:text-white"
            aria-pressed={from === p.from && to === p.to}
            onClick={() => { resetDraft(); setPeriod(p.from, p.to); }}
            type="button"
          >
            {p.label}
          </button>
        ))}
      </div>
      <PeriodFields key={JSON.stringify([from, to, reset])} from={from} to={to} setPeriod={setPeriod} />
      {(from || to) && (
        <div role="status" className="text-xs opacity-70">
          Aplicado: <b>{from || 'sem início'}</b> até <b>{to || 'sem fim'}</b>
        </div>
      )}
    </fieldset>
  );
}

function PeriodFields({ from, to, setPeriod }: { from: string; to: string; setPeriod: (from: string, to: string) => void }) {
  const id = useId();
  const [customFrom, setCustomFrom] = useState(from);
  const [customTo, setCustomTo] = useState(to);
  const [error, setError] = useState('');
  const messageId = `${id}-period-error`;

  function apply() {
    const issue = validateGroupPeriod(customFrom, customTo);
    setError(issue ?? '');
    if (!issue) setPeriod(customFrom, customTo);
  }

  return (
    <>
      <div className="grid gap-2 md:grid-cols-3 items-end">
        <label className="block text-xs">
          De
          <input
            className="mt-1 border rounded px-3 py-2 w-full text-sm"
            type="date"
            value={customFrom}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? messageId : undefined}
            onChange={(e) => { setCustomFrom(e.target.value); setError(''); }}
          />
        </label>
        <label className="block text-xs">
          Até
          <input
            className="mt-1 border rounded px-3 py-2 w-full text-sm"
            type="date"
            value={customTo}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? messageId : undefined}
            onChange={(e) => { setCustomTo(e.target.value); setError(''); }}
          />
        </label>
        <button className="border rounded px-3 py-2" onClick={apply} type="button">Aplicar</button>
      </div>
      {error && <p id={messageId} role="alert" className="text-sm text-red-700">{error}</p>}
    </>
  );
}
