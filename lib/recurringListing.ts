import { calendarDate, frequencies, uuid } from './recurrence';

export type ListedSchedule = {
  id: string;
  description: string;
  amount_cents: number;
  category: string;
  participant_ids: string[];
  frequency: keyof typeof frequencies;
  every: number;
  next_on: string;
  active: boolean;
};

const record = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

export function isListedSchedule(value: unknown): value is ListedSchedule {
  if (!record(value)) return false;
  const { id, description, amount_cents, category, participant_ids, frequency, every, next_on, active } = value;
  return uuid(id) && typeof description === 'string' && typeof category === 'string'
    && typeof amount_cents === 'number' && Number.isSafeInteger(amount_cents) && amount_cents > 0
    && Array.isArray(participant_ids) && participant_ids.length > 0 && participant_ids.every(uuid)
    && new Set(participant_ids.map(id => id.toLowerCase())).size === participant_ids.length
    && typeof frequency === 'string' && Object.prototype.hasOwnProperty.call(frequencies, frequency)
    && typeof every === 'number' && Number.isInteger(every) && every >= 1 && every <= 52
    && calendarDate(next_on) && typeof active === 'boolean';
}

export function readRecurringListing(value: unknown) {
  if (!record(value) || !calendarDate(value.today) || typeof value.truncated !== 'boolean'
      || !Array.isArray(value.schedules) || !value.schedules.every(isListedSchedule)) return null;
  const schedules: ListedSchedule[] = value.schedules;
  if (new Set(schedules.map(schedule => schedule.id.toLowerCase())).size !== schedules.length) return null;
  return { schedules, today: value.today, truncated: value.truncated };
}
