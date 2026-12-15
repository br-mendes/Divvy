export const groupTypeLabel = { trip: 'Viagem', group: 'Grupo', home: 'Casa' } as const;
export type GroupType = keyof typeof groupTypeLabel;

export function groupCreationDraft(name: string, description: string, type: GroupType, fixed: boolean, recurringRules: boolean) {
  const trimmedName = name.trim();
  if (!trimmedName) return null;
  const trimmedDescription = description.trim();
  return {
    name: trimmedName,
    type,
    ...(trimmedDescription ? { description: trimmedDescription } : {}),
    ...(recurringRules ? { is_fixed: type !== 'home' && fixed } : {}),
  };
}

export function groupCreationRejection(status: number, payload: unknown) {
  if (status === 401) return 'session';
  if (status === 400 && payload && typeof payload === 'object' && 'code' in payload && payload.code === 'VALIDATION') return 'validation';
  return null;
}

export function groupCreationLocation(search: Record<string, string | string[] | undefined>) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(search)) {
    if (typeof value === 'string') query.append(key, value);
    else if (value) for (const item of value) query.append(key, item);
  }
  return '/dashboard/create-divvy' + (query.size ? '?' + query.toString() : '');
}
