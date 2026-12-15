export const participantLimit = 100;

export function eligibleSelectedParticipants(eligible: readonly string[], selected: ReadonlySet<string>): string[] {
  return [...new Set(eligible)].filter(id => selected.has(id)).slice(0, participantLimit);
}
