import { brasiliaGroupDay } from './groupPeriod';
import { hundredths } from './splits';

export function expenseDateShortcut(offset: 0 | -1, now = new Date()) {
  const civil = new Date(brasiliaGroupDay(now) + 'T00:00:00Z');
  civil.setUTCDate(civil.getUTCDate() + offset);
  return civil.toISOString().slice(0, 10);
}

export function expensePercentageProgress(ids: readonly string[], shares: Readonly<Record<string, string>>) {
  const invalid = new Set<string>();
  let sum = 0;
  for (const id of new Set(ids)) {
    const value = shares[id];
    const share = hundredths(value?.trim() || '0');
    if (share === null || share > 10000) invalid.add(id);
    else sum += share;
  }
  return { invalid, difference: invalid.size ? null : 10000 - sum };
}

export function expenseDefaultParticipants(ids: readonly string[], viewerId: string | undefined) {
  return { payer: viewerId && ids.includes(viewerId) ? viewerId : ids[0] ?? '', participants: new Set(ids) };
}
