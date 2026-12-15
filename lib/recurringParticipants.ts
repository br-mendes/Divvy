export const participantLimit = 100;

export function eligibleSelectedParticipants(eligible: readonly string[], selected: ReadonlySet<string>): string[] {
  return [...new Set(eligible)].filter(id => selected.has(id)).slice(0, participantLimit);
}

// Add only matching, still eligible members, without dropping an existing selection.
export function addMatchingRecurringParticipants(
  eligible: readonly string[], selected: ReadonlySet<string>, matching: ReadonlySet<string>,
): Set<string> {
  const next = new Set(eligibleSelectedParticipants(eligible, selected));
  for (const id of eligible) {
    if (next.size === participantLimit) break;
    if (matching.has(id)) next.add(id);
  }
  return next;
}
