'use client';

import { useEffect, useId, useReducer, useRef, useState } from 'react';
import { useGroupPeriod } from '@/components/groups/useGroupPeriod';
import { brasiliaGroupDay, groupAppliedPeriodLabel, groupLast30Days, groupMonthRange, validateGroupPeriod } from '@/lib/groupPeriod';

const presets = [
  { label: 'Mês atual', range: (now: Date) => groupMonthRange(0, now) },
  { label: 'Mês anterior', range: (now: Date) => groupMonthRange(-1, now) },
  { label: 'Últimos 30 dias', range: groupLast30Days },
  { label: 'Tudo', range: () => ({ from: '', to: '' }) },
];

export function PeriodPicker() {
  const { from, to, issue, setPeriod } = useGroupPeriod();
  const [reset, resetDraft] = useReducer((n: number) => n + 1, 0);

  const [today, setToday] = useState<string | null>(null);
  useEffect(() => {
    const refresh = () => setToday(brasiliaGroupDay());
    refresh();
    const timer = window.setInterval(refresh, 60_000);
    window.addEventListener('focus', refresh);
    return () => { window.clearInterval(timer); window.removeEventListener('focus', refresh); };
  }, []);
  // Noon UTC is unambiguously on the same calendar day in Brasília.
  const indicatorDay = today ? new Date(today + 'T12:00:00Z') : null;

  return (
    <fieldset id="filtro-periodo" className="border rounded p-3 space-y-2">
      <legend className="px-1 font-semibold">Período</legend>
      <div className="flex flex-wrap gap-2">
        {presets.map((p) => {
          const marker = indicatorDay ? p.range(indicatorDay) : null;
          const pressed = !issue && (marker ? from === marker.from && to === marker.to : p.label === 'Tudo' && !from && !to);
          return (
          <button
            key={p.label}
            className="border rounded px-3 py-1 text-sm aria-pressed:bg-gray-900 aria-pressed:text-white"
            aria-pressed={pressed}
            onClick={() => {
              const now = new Date();
              const selected = p.range(now);
              setToday(brasiliaGroupDay(now));
              resetDraft();
              setPeriod(selected.from, selected.to);
            }}
            type="button"
          >
            {p.label}
          </button>
          );
        })}
      </div>
      {issue&&<p role="alert" className="text-sm text-red-700">{issue} Ajuste as datas ou escolha um atalho.</p>}
      <PeriodFields key={JSON.stringify([from, to, issue, reset])} from={from} to={to} setPeriod={setPeriod} />
      <div role="status" className="text-xs opacity-70">
        Aplicado: <b>{issue?'Nenhum período válido':groupAppliedPeriodLabel(from, to)}</b>. Atalhos pelo horário de Brasília.
      </div>
    </fieldset>
  );
}

function PeriodFields({ from, to, setPeriod }: { from: string; to: string; setPeriod: (from: string, to: string) => void }) {
  const id = useId();
  const [customFrom, setCustomFrom] = useState(from);
  const [customTo, setCustomTo] = useState(to);
  const [error, setError] = useState('');
  const firstDate = useRef<HTMLInputElement>(null);
  const dirty = customFrom !== from || customTo !== to;
  function discard() {
    setCustomFrom(from);
    setCustomTo(to);
    setError('');
    firstDate.current?.focus();
  }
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
            ref={firstDate}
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
        <button className="border rounded px-3 py-2 disabled:opacity-50" onClick={apply} disabled={!dirty} type="button">Aplicar</button>
      </div>
      {dirty && <div className="flex flex-wrap items-center gap-2 text-sm">
        <p role="status">Datas alteradas, ainda não aplicadas.</p>
        <button className="border rounded px-3 py-2" type="button" onClick={discard}>Descartar alterações nas datas</button>
      </div>}
      {error && <p id={messageId} role="alert" className="text-sm text-red-700">{error}</p>}
    </>
  );
}
