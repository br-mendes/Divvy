'use client';

import Link from 'next/link';
import { groupSections,type GroupTabKey } from '@/lib/groupSectionNavigation';

type Props = {
  value: GroupTabKey;
  onChange: (key: GroupTabKey) => void;
  onLinkNavigate: (key: GroupTabKey) => void;
  hrefFor: (key: GroupTabKey) => string;
  contentId: string;
  className?: string;
  recurring?: boolean;
};

export function GroupTabs({ value,onChange,onLinkNavigate,hrefFor,contentId,className,recurring=false }:Props) {
  const tabs=groupSections(recurring);
  return (
    <div className={className ?? ''}>
      <a href={'#'+contentId} className="sr-only focus:not-sr-only focus:inline-block focus:rounded focus:border focus:px-3 focus:py-2">
        Ir para o conteúdo da seção atual
      </a>
      <div className="pb-2 text-sm font-medium sm:hidden">
        <label htmlFor={contentId+'-select'}>Seção do grupo</label>
        <select id={contentId+'-select'} className="mt-1 block min-h-11 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-base focus-visible:ring-2 focus-visible:ring-gray-900"
          value={value} onChange={event=>{
            const next=tabs.find(tab=>tab.key===event.target.value);
            if(next&&next.key!==value) onChange(next.key);
          }}>
          {tabs.map(tab=><option key={tab.key} value={tab.key}>{tab.label}</option>)}
        </select>
      </div>
      <nav aria-label="Seções do grupo" className="hidden flex-wrap gap-2 border-b border-gray-200 pb-2 sm:flex">
        {tabs.map(t=>{
          const active=value===t.key;
          return <Link key={t.key} href={hrefFor(t.key)} prefetch={false} scroll={false}
            aria-current={active?'page':undefined}
            onNavigate={event=>{if(active)event.preventDefault();else onLinkNavigate(t.key);}}
            className={['inline-flex min-h-11 items-center rounded px-3 py-1 text-sm transition focus-visible:ring-2 focus-visible:ring-gray-900 focus-visible:ring-offset-2',
              active?'bg-black text-white':'border border-gray-300 text-gray-700 hover:bg-gray-50'].join(' ')}>
            {t.label}
          </Link>;
        })}
      </nav>
    </div>
  );
}
export default GroupTabs;
