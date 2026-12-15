'use client';

import * as React from 'react';

export type GroupTabKey =
  | 'expenses'
  | 'recurring'
  | 'categories'
  | 'balances'
  | 'payments'
  | 'members'
  | 'invites'
  | 'requests'
  | 'periods';

type TabDef = { key: GroupTabKey; label: string };

const TABS: TabDef[] = [
  { key: 'expenses', label: 'Despesas' },
  { key: 'recurring', label: 'Recorrentes' },
  { key: 'categories', label: 'Categorias' },
  { key: 'balances', label: 'Saldos' },
  { key: 'payments', label: 'Pagamentos' },
  { key: 'members', label: 'Membros' },
  { key: 'invites', label: 'Convites' },
  { key: 'requests', label: 'Solicitações' },
  { key: 'periods', label: 'Períodos' },
];

type Props = {
  value: GroupTabKey;
  onChange: (key: GroupTabKey) => void;
  className?: string;
  recurring?: boolean;
};

export function GroupTabs({ value, onChange, className, recurring = false }: Props) {
  const tabs = TABS.filter(tab => recurring || tab.key !== 'recurring');
  const current = tabs.find(tab => tab.key === value)?.key ?? 'expenses';
  return (
    <div className={className ?? ''}>
      <label className="block pb-2 text-sm font-medium sm:hidden">Seção do grupo
        <select className="mt-1 block min-h-11 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-base focus-visible:ring-2 focus-visible:ring-gray-900"
          value={current} onChange={event => {
            const next = tabs.find(tab => tab.key === event.target.value);
            if (next && next.key !== current) onChange(next.key);
          }}>
          {tabs.map(tab => <option key={tab.key} value={tab.key}>{tab.label}</option>)}
        </select>
      </label>
      <nav aria-label="Seções do grupo" className="hidden flex-wrap gap-2 border-b border-gray-200 pb-2 sm:flex">
        {tabs.map((t) => {
          const active = current === t.key;
          return (
            <button
              key={t.key}
              type="button"
              aria-current={active ? 'true' : undefined}
              onClick={() => { if (!active) onChange(t.key); }}
              className={[
                'rounded min-h-11 px-3 py-1 text-sm transition focus-visible:ring-2 focus-visible:ring-gray-900 focus-visible:ring-offset-2',
                active
                  ? 'bg-black text-white'
                  : 'border border-gray-300 text-gray-700 hover:bg-gray-50',
              ].join(' ')}
            >
              {t.label}
            </button>
          );
        })}
      </nav>
    </div>
  );
}

export default GroupTabs;