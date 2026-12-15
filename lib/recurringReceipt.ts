import { uuid } from './recurrence';
import { isListedSchedule } from './recurringListing';

export type RecurringAction =
  | { type: 'create'; description: string; amountCents: number; startOn: string; frequency: string; every: number; category: string; participants: string[] }
  | { type: 'toggle'; id: string; active: boolean }
  | { type: 'generate'; group: string; due: string };

export function recurringReceipt(status: number, body: unknown, expected: RecurringAction) {
  const data = body && typeof body === 'object' ? body as Record<string, unknown> : null;
  if ([400, 401, 403, 404, 409].includes(status) && data?.ok === false) {
    return { kind: 'rejected', message: typeof data.message === 'string' && data.message.trim()
      ? data.message : 'A ação não foi aceita. Confira os dados.' } as const;
  }
  if (status === (expected.type === 'toggle' ? 200 : 201) && data) {
    if (expected.type === 'generate') {
      if (data.expense && typeof data.expense === 'object') {
        const expense = data.expense as Record<string, unknown>;
        if (uuid(expense.id) && expense.divvyid === expected.group && expense.date === expected.due) {
          return { kind: 'confirmed' } as const;
        }
      }
    } else if (isListedSchedule(data.schedule)) {
      const s = data.schedule;
      if (expected.type === 'toggle') {
        if (s.id === expected.id && s.active === expected.active) return { kind: 'confirmed' } as const;
      } else if (s.active && s.description === expected.description && s.amount_cents === expected.amountCents &&
          s.next_on === expected.startOn && s.frequency === expected.frequency && s.every === expected.every &&
          s.category === expected.category && s.participant_ids.length === expected.participants.length &&
          new Set(s.participant_ids).size === s.participant_ids.length &&
          s.participant_ids.every(id => expected.participants.includes(id))) return { kind: 'confirmed' } as const;
    }
  }
  return { kind: 'uncertain' } as const;
}
