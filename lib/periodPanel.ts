import { exportPeriod } from './expenseCsv';

export type PeriodRange = { from: string; to: string };

export function selectedClosingRange(params: URLSearchParams): PeriodRange | null {
  const range = exportPeriod(params);
  return range?.from && range.to ? { from: range.from, to: range.to } : null;
}

export function historicalPeriodRange(from: unknown, to: unknown): PeriodRange | null {
  return typeof from === 'string' && typeof to === 'string'
    ? selectedClosingRange(new URLSearchParams({ from, to })) : null;
}

type ExpectedPeriod = { status: 'closed'; range: PeriodRange } | { status: 'open'; id: string; range?: PeriodRange };

export function confirmsPeriodChange(body: unknown, expected: ExpectedPeriod): boolean {
  if (!body || typeof body !== 'object' || !('ok' in body) || body.ok !== true || !('period' in body)) return false;
  const period = body.period;
  if (!period || typeof period !== 'object') return false;
  const { id, status, period_from, period_to } = period as Record<string, unknown>;
  if (typeof id !== 'string' || !id.trim() || status !== expected.status) return false;
  if (expected.status === 'open' && id !== expected.id) return false;
  if (!expected.range) return expected.status === 'open';
  return period_from === expected.range.from && period_to === expected.range.to;
}

export const displayPeriodDay = (day: unknown) =>
  typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day) ? day.split('-').reverse().join('/') : 'data indisponível';
