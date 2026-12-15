import { calendarDate, uuid } from './recurrence';

const states = ['pending', 'confirmed', 'rejected', 'withdrawn'] as const;
export type SettlementState = typeof states[number];
type SettlementListingRow = {
  id: string;
  from_user_id: string;
  to_user_id: string;
  amount_cents: number;
  paid_on: string;
  status: SettlementState;
};

const object = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

function validRow(value: unknown): value is SettlementListingRow {
  if (!object(value)) return false;
  return uuid(value.id) && uuid(value.from_user_id) && uuid(value.to_user_id)
    && typeof value.amount_cents === 'number' && Number.isSafeInteger(value.amount_cents) && value.amount_cents > 0
    && calendarDate(value.paid_on)
    && states.some(status => value.status === status);
}

export function readSettlementListing(value: unknown) {
  if (!object(value) || !Array.isArray(value.records) || !value.records.every(validRow)
      || !uuid(value.currentUser) || !calendarDate(value.today)
      || (value.nextCursor !== null
        && (typeof value.nextCursor !== 'string' || !/^[A-Za-z0-9_-]{1,160}$/.test(value.nextCursor)
          || value.records.length === 0))) return null;
  const records: SettlementListingRow[] = value.records;
  return { records, nextCursor: value.nextCursor, currentUser: value.currentUser, today: value.today };
}
