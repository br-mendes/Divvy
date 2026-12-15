import { groupHeaderDate } from './groupHeaderDate';

export function groupCardDate(primary: unknown, fallback: unknown) {
  return groupHeaderDate(primary) ?? groupHeaderDate(fallback);
}

export function groupCardMemberLabel(count: unknown) {
  return typeof count === 'number' && Number.isSafeInteger(count) && count >= 0
    ? count + (count === 1 ? ' membro' : ' membros') : null;
}
