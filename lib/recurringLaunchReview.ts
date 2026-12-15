import type { ListedSchedule } from './recurringListing';

export function recurringLaunchMatches(
  reviewed: ListedSchedule, current: ListedSchedule | undefined, today: string,
) {
  if (!today || !current || !reviewed.active || !current.active || current.next_on > today) return false;
  if (current.id !== reviewed.id || current.next_on !== reviewed.next_on ||
      current.amount_cents !== reviewed.amount_cents || current.description !== reviewed.description ||
      current.category !== reviewed.category || current.frequency !== reviewed.frequency || current.every !== reviewed.every) return false;
  const participants=new Set(reviewed.participant_ids);
  return participants.size === reviewed.participant_ids.length && participants.size === current.participant_ids.length
    && new Set(current.participant_ids).size === participants.size && current.participant_ids.every(id=>participants.has(id));
}
