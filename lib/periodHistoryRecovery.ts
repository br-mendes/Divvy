import type { PeriodRange } from './periodPanel';
import type { Review } from './periodHistoryNavigation';

type HistoryRow = { id: string; status: string; period_from: string; period_to: string };
type RangeReader = (from: string, to: string) => PeriodRange | null;

export function overlappingClosedPeriods(
  target: PeriodRange, rows: readonly HistoryRow[], parse: RangeReader, skipId?: string,
) {
  return rows.filter(row => {
    if (!row || row.status !== 'closed' || row.id === skipId) return false;
    const range = parse(row.period_from,row.period_to);
    return !!range && range.from <= target.to && target.from <= range.to;
  });
}

export function periodObservedAfterUncertainWrite(
  target: Review, rows: readonly HistoryRow[], parse: RangeReader,
): 'closed' | 'open' | 'missing' | 'unclear' {
  const matches = rows.filter(row => {
    if (!row || (target.action === 'reopen' && row.id !== target.id)) return false;
    const range = parse(row.period_from,row.period_to);
    return !!range && range.from === target.range.from && range.to === target.range.to;
  });
  if (!matches.length) return 'missing';
  if (matches.length !== 1) return 'unclear';
  const status = matches[0].status;
  return status === 'closed' || status === 'open' ? status : 'unclear';
}
