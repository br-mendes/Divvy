'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { readGroupPeriodQuery, updateGroupPeriodQuery } from '@/lib/groupPeriod';

export function useGroupPeriod() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const {from,to,issue}=readGroupPeriodQuery(searchParams);

  function setPeriod(nextFrom: string, nextTo: string) {
    const next=updateGroupPeriodQuery(searchParams,nextFrom,nextTo);
    router.replace(next ? pathname+'?'+next : pathname,{scroll:false});
  }

  return { from, to, issue, setPeriod };
}
