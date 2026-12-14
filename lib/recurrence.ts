import { hundredths } from './splits';

export const frequencies = { daily: 'Dia(s)', weekly: 'Semana(s)', monthly: 'Mês(es)', yearly: 'Ano(s)' } as const;
export const recurringCategories = {
  food: 'Alimentação', transport: 'Transporte', accommodation: 'Hospedagem',
  activity: 'Atividade', utilities: 'Contas', shopping: 'Compras', other: 'Outros',
};
export const uuid = (v: unknown): v is string =>
  typeof v === 'string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(v);
export function calendarDate(v: unknown): v is string {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v) || v < '2000-01-01') return false;
  const date = new Date(v + 'T00:00:00Z');
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0,10) === v;
}
export function todayInBrasilia(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now);
  const part = (key: string) => parts.find(p => p.type === key)?.value;
  return [part('year'), part('month'), part('day')].join('-');
}
export function parseSchedule(body: Record<string, unknown>) {
  const description = typeof body.description === 'string' ? body.description.trim() : '';
  const frequency = body.frequency;
  const category = body.category;
  const every = (typeof body.every === 'number' || typeof body.every === 'string' && /^\d+$/.test(body.every))
    ? Number(body.every) : NaN;
  const amount = hundredths(body.amount);
  const ids = Array.isArray(body.participants) && body.participants.every(uuid)
    ? (body.participants as string[]).map(x => x.toLowerCase()) : [];
  if (!description || description.length > 200 || !amount || amount > 999999999999
      || typeof frequency !== 'string' || !Object.prototype.hasOwnProperty.call(frequencies, frequency)
      || typeof category !== 'string' || !Object.prototype.hasOwnProperty.call(recurringCategories, category)
      || !Number.isInteger(every) || every < 1 || every > 52
      || !calendarDate(body.startOn) || body.startOn < todayInBrasilia()
      || !ids.length || ids.length > 100 || new Set(ids).size !== ids.length) return null;
  return { description, frequency, category, every, amount_cents: amount, participant_ids: ids, start_on: body.startOn };
}
