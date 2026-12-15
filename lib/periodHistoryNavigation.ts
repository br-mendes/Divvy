import { historicalPeriodRange, type PeriodRange } from './periodPanel';

export function periodOverlapsMonth(range: PeriodRange | null, month: string): boolean {
  if (!month) return true;
  if (!range || !/^[0-9]{4}-(0[1-9]|1[0-2])$/.test(month) || month.startsWith('0000')) return false;
  // Comparing calendar months works for a period that begins before or ends after the chosen month.
  return range.from.slice(0, 7) <= month && range.to.slice(0, 7) >= month;
}

export function monthOfSelectedPeriod(range: PeriodRange | null): string {
  if (!range) return '';
  const validated = historicalPeriodRange(range.from, range.to);
  if (!validated) return '';
  const start = validated.from.slice(0, 7);
  return validated.to.slice(0, 7) === start ? start : '';
}

export function periodDestination(groupId: string, range: PeriodRange, tab: 'expenses' | 'balances') {
  return '/groups/' + encodeURIComponent(groupId) + '?' + new URLSearchParams({tab, from:range.from, to:range.to});
}

export type Review = {action:'close'; range:PeriodRange} | {action:'reopen'; range:PeriodRange; id:string};

export function periodReviewMatches(
  review:Review, current:PeriodRange | null,
  rows:ReadonlyArray<{id:string;status:string;period_from:string;period_to:string}>
) {
  const same = (range:PeriodRange|null) => range?.from===review.range.from && range.to===review.range.to;
  if (review.action==='reopen') return rows.some(row=>row.id===review.id && row.status==='closed'
    && same(historicalPeriodRange(row.period_from,row.period_to)));
  return same(current) && !rows.some(row=>row.status==='closed'
    && same(historicalPeriodRange(row.period_from,row.period_to)));
}
