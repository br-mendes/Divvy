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
