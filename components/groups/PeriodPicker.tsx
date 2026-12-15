'use client';

import { useMemo, useState } from 'react';
import { useGroupPeriod } from '@/components/groups/useGroupPeriod';

import { groupLast30Days, groupMonthRange } from '@/lib/groupPeriod';

export function PeriodPicker() {
  const { from, to, setPeriod } = useGroupPeriod();
  const [customFrom, setCustomFrom] = useState(from);
  const [customTo, setCustomTo] = useState(to);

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
    <div className="border rounded p-3 space-y-2">
      <div className="font-semibold">Período</div>

      <div className="flex flex-wrap gap-2">
        {presets.map((p) => (
          <button
            key={p.label}
            className="border rounded px-3 py-1 text-sm"
            onClick={() => setPeriod(p.from, p.to)}
            type="button"
          >
            {p.label}
          </button>
        ))}
      </div>

      <div className="grid gap-2 md:grid-cols-3 items-end">
        <div>
          <div className="text-xs opacity-70 mb-1">De</div>
          <input
            className="border rounded px-3 py-2 w-full"
            type="date"
            value={customFrom}
            onChange={(e) => setCustomFrom(e.target.value)}
          />
        </div>
        <div>
          <div className="text-xs opacity-70 mb-1">Até</div>
          <input
            className="border rounded px-3 py-2 w-full"
            type="date"
            value={customTo}
            onChange={(e) => setCustomTo(e.target.value)}
          />
        </div>
        <button
          className="border rounded px-3 py-2"
          onClick={() => setPeriod(customFrom, customTo)}
          type="button"
        >
          Aplicar
        </button>
      </div>

      {(from || to) && (
        <div className="text-xs opacity-70">
          Aplicado: <b>{from || '...'}</b> até <b>{to || '...'}</b>
        </div>
      )}
    </div>
  );
}
